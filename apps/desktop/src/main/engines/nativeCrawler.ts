/**
 * Traditional (non-JS-rendered) crawler for the native scan engine - a
 * same-origin breadth-first walk that records every response so the passive
 * rules engine can analyze it, plus every discovered link/form so the
 * fuzzer has targets to test. Deliberately uses regex-based HTML extraction
 * rather than a DOM/HTML parser dependency, matching loginFormDetector.ts's
 * approach - keeps the portable app's dependency footprint small, and login
 * pages/link markup in practice are simple enough not to need a real parser.
 *
 * Does not execute JavaScript, so client-rendered (SPA) routes that aren't
 * reachable via a server-rendered <a href> won't be discovered - the same
 * documented limitation ZAP's traditional (non-AJAX) spider has.
 */

import { extractLoginFormFromHtml } from "./loginFormDetector";

const MAX_PAGES = 150;
const REQUEST_TIMEOUT_MS = 15_000;
const CRAWL_DELAY_MS = 150;
/** Caps automatic re-login attempts per crawl - without this, genuinely wrong credentials would re-trigger a login attempt on every single page that looks logged-out, turning one bad login into hundreds of pointless requests. */
const MAX_REAUTH_ATTEMPTS = 2;

export interface CrawledPage {
  url: string;
  status: number;
  /** Lowercased header name -> value, one entry each (multi-value headers other than set-cookie are joined with ", "). */
  headers: Record<string, string>;
  setCookieHeaders: string[];
  body: string;
}

export interface DiscoveredForm {
  actionUrl: string;
  method: "GET" | "POST";
  /** Field name -> default value from the markup (hidden/text defaults; password fields are excluded so a stray crawl never echoes a real credential value into a finding). */
  fields: Record<string, string>;
}

export interface NativeCrawlResult {
  pages: CrawledPage[];
  forms: DiscoveredForm[];
}

function extractAttr(tag: string, attr: string): string | undefined {
  const match = tag.match(new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, "i"));
  return match?.[1];
}

function extractLinks(html: string, pageUrl: string): string[] {
  const links: string[] = [];
  const anchorRegex = /<a\b[^>]*href\s*=\s*["']([^"']*)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchorRegex.exec(html))) {
    const href = match[1];
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("javascript:")) continue;
    try {
      links.push(new URL(href, pageUrl).toString());
    } catch {
      // Malformed href - skip rather than fail the whole crawl.
    }
  }
  return links;
}

function extractForms(html: string, pageUrl: string): DiscoveredForm[] {
  const forms: DiscoveredForm[] = [];
  const formRegex = /<form\b[^>]*>[\s\S]*?<\/form>/gi;
  let formMatch: RegExpExecArray | null;
  while ((formMatch = formRegex.exec(html))) {
    const formHtml = formMatch[0];
    const formTag = formHtml.match(/<form\b[^>]*>/i)?.[0] ?? "";
    const action = extractAttr(formTag, "action");
    const method = extractAttr(formTag, "method")?.toUpperCase() === "GET" ? "GET" : "POST";
    let actionUrl: string;
    try {
      actionUrl = new URL(action || "", pageUrl).toString();
    } catch {
      continue;
    }

    const fields: Record<string, string> = {};
    const inputRegex = /<(input|textarea|select)\b[^>]*>/gi;
    let inputMatch: RegExpExecArray | null;
    while ((inputMatch = inputRegex.exec(formHtml))) {
      const tag = inputMatch[0];
      const type = (extractAttr(tag, "type") ?? "text").toLowerCase();
      const name = extractAttr(tag, "name");
      if (!name || type === "password" || type === "submit" || type === "button" || type === "file") continue;
      fields[name] = extractAttr(tag, "value") ?? "";
    }
    if (Object.keys(fields).length > 0) {
      forms.push({ actionUrl, method, fields });
    }
  }
  return forms;
}

async function fetchPage(url: string, headers: Record<string, string>): Promise<CrawledPage | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers, redirect: "follow", signal: controller.signal });
    const body = await response.text();
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") return;
      responseHeaders[key.toLowerCase()] = value;
    });
    return {
      url: response.url || url,
      status: response.status,
      headers: responseHeaders,
      setCookieHeaders: response.headers.getSetCookie?.() ?? [],
      body,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function crawlSite(
  /**
   * One or more seed URLs to start from - always includes the site origin
   * AND the user's actual target URL (see NativeEngine.crawl()). If the
   * origin redirects to a dead-end unauthenticated/unauthorized page (common
   * on apps gated by a login), the target URL itself might still be a real,
   * reachable page with real content and links - ZAP's own engine has an
   * equivalent fallback (it explicitly visits the login URL when form-auth
   * setup fails, via accessUrl), and without this the native crawler could
   * silently visit nothing but that one dead-end page.
   */
  startUrls: string | string[],
  headers: Record<string, string>,
  isCancelled: () => boolean,
  onProgress: (pagesVisited: number) => void,
  /**
   * Called when a fetched page looks like a login form - i.e. the session
   * appears to have dropped mid-crawl. Returning new headers re-fetches the
   * current page with them before continuing, mirroring ZAP's Forced User
   * Mode (which re-authenticates automatically on the same signal) instead
   * of silently crawling the rest of the site unauthenticated. Omit to
   * disable (matches old behavior) - only meaningful for Form Login, since
   * other auth types have no session to lose.
   */
  reauthenticate?: () => Promise<Record<string, string> | null>,
): Promise<NativeCrawlResult> {
  const seeds = Array.isArray(startUrls) ? startUrls : [startUrls];
  const origin = new URL(seeds[0]).origin;
  const visited = new Set<string>();
  const queue: string[] = [...new Set(seeds)];
  const pages: CrawledPage[] = [];
  const forms: DiscoveredForm[] = [];
  let currentHeaders = headers;
  let reauthAttemptsRemaining = reauthenticate ? MAX_REAUTH_ATTEMPTS : 0;

  while (queue.length > 0 && pages.length < MAX_PAGES) {
    if (isCancelled()) break;
    const url = queue.shift()!;
    const normalized = url.split("#")[0];
    if (visited.has(normalized)) continue;
    visited.add(normalized);

    let page = await fetchPage(normalized, currentHeaders);
    if (page && extractLoginFormFromHtml(page.body, page.url) && reauthAttemptsRemaining > 0) {
      reauthAttemptsRemaining--;
      const newHeaders = await reauthenticate!();
      if (newHeaders) {
        currentHeaders = newHeaders;
        page = await fetchPage(normalized, currentHeaders);
      }
    }
    if (page) {
      pages.push(page);
      onProgress(pages.length);
      forms.push(...extractForms(page.body, page.url));

      const contentType = page.headers["content-type"] ?? "";
      if (contentType.includes("html")) {
        for (const link of extractLinks(page.body, page.url)) {
          let linkUrl: URL;
          try {
            linkUrl = new URL(link);
          } catch {
            continue;
          }
          if (linkUrl.origin === origin && !visited.has(linkUrl.toString().split("#")[0])) {
            queue.push(linkUrl.toString());
          }
        }
      }
    }
    await sleep(CRAWL_DELAY_MS);
  }

  return { pages, forms };
}
