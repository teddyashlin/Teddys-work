/**
 * Native passive-scan rule engine - analyzes already-fetched response
 * headers/bodies for the same class of misconfiguration/disclosure issues
 * ZAP's passive scanner flags (CSP gaps, missing security headers, cookie
 * flags, cache-control, information disclosure). Sends zero additional
 * traffic to the target - every check here runs against pages the crawler
 * already fetched, which is what makes this safe to run without ZAP.
 */
import type { Severity } from "@shared";
import type { RawEngineFinding } from "./types";
import type { CrawledPage } from "./nativeCrawler";

const CACHE_SENSITIVE_PATH_HINTS = /account|profile|admin|dashboard|settings|billing|order/i;

const DEBUG_ERROR_SIGNATURES: RegExp[] = [
  /traceback \(most recent call last\)/i,
  /system\.\w*exception/i,
  /at\s+[\w$.]+\([^()]*:\d+:\d+\)/,
  /fatal error:/i,
  /warning:\s+\S+\(\):/i,
  /stack trace:/i,
  /org\.apache\.\w+exception/i,
];

const SUSPICIOUS_COMMENT_KEYWORDS = /todo|fixme|password|secret|api[_-]?key|internal use only|do not deploy/i;

interface FindingInit {
  alertName: string;
  severity: Severity;
  confidence: "high" | "medium" | "low";
  url: string;
  description: string;
  solution: string;
  cweId?: string;
  wascId?: string;
  alertRef: string;
  evidence?: string;
  parameter?: string;
  attack?: string;
  inputVector?: string;
}

function makeFinding(init: FindingInit): RawEngineFinding {
  return {
    alertName: init.alertName,
    severity: init.severity,
    confidence: init.confidence,
    url: init.url,
    description: init.description,
    solution: init.solution,
    cweId: init.cweId,
    wascId: init.wascId,
    alertReference: init.alertRef,
    evidence: init.evidence,
    parameter: init.parameter,
    attack: init.attack,
    inputVector: init.inputVector ?? "Response Header",
    sourceEngine: "Passive (Native)",
  };
}

function parseCsp(value: string): Map<string, string[]> {
  const directives = new Map<string, string[]>();
  for (const part of value.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) continue;
    const [name, ...values] = tokens;
    directives.set(name.toLowerCase(), values);
  }
  return directives;
}

const CSP_FALLBACK_DIRECTIVES = ["script-src", "style-src", "img-src", "connect-src", "font-src", "frame-src", "object-src"];

function checkCsp(page: CrawledPage): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  const csp = page.headers["content-security-policy"];
  if (!csp) {
    findings.push(
      makeFinding({
        alertName: "CSP Header Not Set",
        severity: "medium",
        confidence: "high",
        url: page.url,
        description:
          "This response has no Content-Security-Policy header. CSP is a defense-in-depth control against XSS and data-injection attacks by restricting which sources of content the browser may load.",
        solution: "Add a Content-Security-Policy header that restricts script, style, and other content sources to known-trusted origins.",
        cweId: "693",
        wascId: "15",
        alertRef: "native-csp-missing",
      }),
    );
    return findings;
  }

  const directives = parseCsp(csp);

  if (!directives.has("default-src")) {
    const missingFallbacks = CSP_FALLBACK_DIRECTIVES.filter((d) => !directives.has(d));
    if (missingFallbacks.length > 0) {
      findings.push(
        makeFinding({
          alertName: "CSP: Failure to Define Directive with No Fallback",
          severity: "medium",
          confidence: "high",
          url: page.url,
          description:
            "The Content-Security-Policy fails to define a directive that has no fallback, meaning the missing directive allows anything. " +
            `Missing directive(s) with no default-src fallback: ${missingFallbacks.join(", ")}.`,
          solution: "Define default-src as a safe fallback, or explicitly define every fetch directive your application actually needs.",
          cweId: "693",
          wascId: "15",
          alertRef: "native-csp-nofallback",
          parameter: "Content-Security-Policy",
          attack: csp,
        }),
      );
    }
  }

  for (const [name, values] of directives) {
    if (values.includes("*")) {
      findings.push(
        makeFinding({
          alertName: "CSP: Wildcard Directive",
          severity: "medium",
          confidence: "high",
          url: page.url,
          description: `The Content-Security-Policy directive "${name}" allows any source ("*"), which defeats the purpose of restricting where content may be loaded from.`,
          solution: `Replace the wildcard in "${name}" with an explicit allowlist of trusted origins.`,
          cweId: "693",
          wascId: "15",
          alertRef: "native-csp-wildcard",
          parameter: "Content-Security-Policy",
          attack: csp,
        }),
      );
    }
  }

  const scriptSrc = directives.get("script-src") ?? directives.get("default-src");
  if (scriptSrc?.includes("'unsafe-eval'")) {
    findings.push(
      makeFinding({
        alertName: "CSP: script-src unsafe-eval",
        severity: "medium",
        confidence: "high",
        url: page.url,
        description: "script-src includes 'unsafe-eval', which allows eval() and similar dynamic code execution - a common XSS escalation path.",
        solution: "Remove 'unsafe-eval' from script-src and refactor code that relies on eval()/new Function().",
        cweId: "693",
        wascId: "15",
        alertRef: "native-csp-unsafe-eval",
        parameter: "Content-Security-Policy",
        attack: csp,
      }),
    );
  }
  if (scriptSrc?.includes("'unsafe-inline'")) {
    findings.push(
      makeFinding({
        alertName: "CSP: script-src unsafe-inline",
        severity: "medium",
        confidence: "high",
        url: page.url,
        description: "script-src includes 'unsafe-inline', which allows inline <script> blocks and inline event handlers to run - largely defeating CSP's XSS protection.",
        solution: "Remove 'unsafe-inline' from script-src and migrate to nonces/hashes or externalized scripts.",
        cweId: "693",
        wascId: "15",
        alertRef: "native-csp-unsafe-inline-script",
        parameter: "Content-Security-Policy",
        attack: csp,
      }),
    );
  }
  const styleSrc = directives.get("style-src") ?? directives.get("default-src");
  if (styleSrc?.includes("'unsafe-inline'")) {
    findings.push(
      makeFinding({
        alertName: "CSP: style-src unsafe-inline",
        severity: "low",
        confidence: "high",
        url: page.url,
        description: "style-src includes 'unsafe-inline', allowing inline <style> blocks/style attributes - a lower-severity but still avoidable CSP weakening.",
        solution: "Remove 'unsafe-inline' from style-src and migrate to nonces/hashes or externalized stylesheets.",
        cweId: "693",
        wascId: "15",
        alertRef: "native-csp-unsafe-inline-style",
        parameter: "Content-Security-Policy",
        attack: csp,
      }),
    );
  }

  return findings;
}

function checkHsts(page: CrawledPage): RawEngineFinding[] {
  if (!page.url.startsWith("https://") || page.headers["strict-transport-security"]) return [];
  return [
    makeFinding({
      alertName: "Strict-Transport-Security Header Not Set",
      severity: "low",
      confidence: "high",
      url: page.url,
      description: "This HTTPS response does not set Strict-Transport-Security, so browsers won't be told to always use HTTPS for this host - leaving an opening for protocol-downgrade/SSL-stripping attacks.",
      solution: "Add a Strict-Transport-Security header (e.g. max-age=31536000; includeSubDomains) to every HTTPS response.",
      cweId: "319",
      wascId: "15",
      alertRef: "native-hsts-missing",
    }),
  ];
}

function checkXContentTypeOptions(page: CrawledPage): RawEngineFinding[] {
  if (page.headers["x-content-type-options"]) return [];
  return [
    makeFinding({
      alertName: "X-Content-Type-Options Header Missing",
      severity: "low",
      confidence: "high",
      url: page.url,
      description: "This response does not set X-Content-Type-Options: nosniff, so older browsers may MIME-sniff the response into a different (potentially executable) content type than declared.",
      solution: "Add \"X-Content-Type-Options: nosniff\" to every response.",
      cweId: "693",
      wascId: "15",
      alertRef: "native-xcto-missing",
    }),
  ];
}

function checkClickjacking(page: CrawledPage): RawEngineFinding[] {
  const csp = page.headers["content-security-policy"];
  const hasFrameAncestors = csp ? parseCsp(csp).has("frame-ancestors") : false;
  if (page.headers["x-frame-options"] || hasFrameAncestors) return [];
  return [
    makeFinding({
      alertName: "Missing Anti-clickjacking Header",
      severity: "medium",
      confidence: "medium",
      url: page.url,
      description: "This response sets neither X-Frame-Options nor a CSP frame-ancestors directive, so the page can potentially be embedded in an attacker's <iframe> for a clickjacking attack.",
      solution: "Add \"X-Frame-Options: DENY\" (or SAMEORIGIN) or a CSP frame-ancestors directive.",
      cweId: "1021",
      wascId: "15",
      alertRef: "native-clickjacking",
    }),
  ];
}

function checkCookies(page: CrawledPage): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  const isHttps = page.url.startsWith("https://");
  for (const rawCookie of page.setCookieHeaders) {
    const attrs = rawCookie.split(";").map((a) => a.trim());
    const cookieName = attrs[0]?.split("=")[0] ?? "unknown";
    const lower = attrs.map((a) => a.toLowerCase());

    if (isHttps && !lower.includes("secure")) {
      findings.push(
        makeFinding({
          alertName: "Cookie Without Secure Flag",
          severity: "low",
          confidence: "high",
          url: page.url,
          description: `Cookie "${cookieName}" is set without the Secure flag over HTTPS, so it could be sent over an unencrypted connection if one is ever made.`,
          solution: `Set the Secure attribute on the "${cookieName}" cookie.`,
          cweId: "614",
          wascId: "13",
          alertRef: "native-cookie-secure",
          parameter: cookieName,
          attack: rawCookie,
          inputVector: "Response Header",
        }),
      );
    }
    if (!lower.some((a) => a.startsWith("httponly"))) {
      findings.push(
        makeFinding({
          alertName: "Cookie No HttpOnly Flag",
          severity: "low",
          confidence: "high",
          url: page.url,
          description: `Cookie "${cookieName}" is set without the HttpOnly flag, so client-side JavaScript (including an XSS payload) could read it.`,
          solution: `Set the HttpOnly attribute on the "${cookieName}" cookie unless client-side script genuinely needs to read it.`,
          cweId: "1004",
          wascId: "13",
          alertRef: "native-cookie-httponly",
          parameter: cookieName,
          attack: rawCookie,
          inputVector: "Response Header",
        }),
      );
    }
    if (!lower.some((a) => a.startsWith("samesite"))) {
      findings.push(
        makeFinding({
          alertName: "Cookie without SameSite Attribute",
          severity: "low",
          confidence: "high",
          url: page.url,
          description: `Cookie "${cookieName}" does not set a SameSite attribute, leaving its cross-site request behavior to the browser's default rather than an explicit CSRF-hardening choice.`,
          solution: `Set SameSite=Lax or SameSite=Strict on the "${cookieName}" cookie.`,
          cweId: "1275",
          wascId: "13",
          alertRef: "native-cookie-samesite",
          parameter: cookieName,
          attack: rawCookie,
          inputVector: "Response Header",
        }),
      );
    }
  }
  return findings;
}

function checkCorsMisconfig(page: CrawledPage): RawEngineFinding[] {
  const acao = page.headers["access-control-allow-origin"];
  const acac = page.headers["access-control-allow-credentials"];
  if (acao === "*" && acac?.toLowerCase() === "true") {
    return [
      makeFinding({
        alertName: "Cross-Domain Misconfiguration",
        severity: "high",
        confidence: "high",
        url: page.url,
        description: "This response allows credentialed requests (Access-Control-Allow-Credentials: true) from any origin (Access-Control-Allow-Origin: *) - browsers block this combination, but it signals a serious CORS misconfiguration if the server ever reflects a specific origin instead.",
        solution: "Never combine a wildcard Access-Control-Allow-Origin with Access-Control-Allow-Credentials: true. Return an explicit, validated origin instead of '*' when credentials are allowed.",
        cweId: "942",
        wascId: "14",
        alertRef: "native-cors-misconfig",
        parameter: "Access-Control-Allow-Origin",
        attack: `${acao} / Access-Control-Allow-Credentials: ${acac}`,
      }),
    ];
  }
  return [];
}

function checkSubresourceIntegrity(page: CrawledPage): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  const pageOrigin = new URL(page.url).origin;
  const tagRegex = /<(script|link)\b[^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(page.body))) {
    const tag = match[0];
    const isScript = match[1].toLowerCase() === "script";
    const srcAttr = isScript ? "src" : "href";
    const src = tag.match(new RegExp(`${srcAttr}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
    if (!src || !/^https?:\/\//i.test(src)) continue;
    if (!isScript && !/rel\s*=\s*["']stylesheet["']/i.test(tag)) continue;
    let srcOrigin: string;
    try {
      srcOrigin = new URL(src).origin;
    } catch {
      continue;
    }
    if (srcOrigin === pageOrigin) continue;
    if (/integrity\s*=/i.test(tag)) continue;
    findings.push(
      makeFinding({
        alertName: "Sub Resource Integrity Attribute Missing",
        severity: "medium",
        confidence: "medium",
        url: page.url,
        description: `A cross-origin ${isScript ? "script" : "stylesheet"} is loaded from "${src}" without a Subresource Integrity ("integrity") attribute - if that third party is compromised, the served file could be modified without this page detecting it.`,
        solution: "Add an integrity attribute (SHA-384 hash) to every cross-origin <script>/<link rel=stylesheet> tag.",
        cweId: "829",
        wascId: "15",
        alertRef: "native-sri-missing",
        parameter: src,
        inputVector: "Response Body",
      }),
    );
  }
  return findings;
}

function checkVersionDisclosure(page: CrawledPage): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  const server = page.headers["server"];
  if (server && /\d+\.\d+/.test(server)) {
    findings.push(
      makeFinding({
        alertName: "Server Leaks Version Information via 'Server' HTTP Response Header",
        severity: "low",
        confidence: "high",
        url: page.url,
        description: `The Server header discloses a specific software version ("${server}"), which helps an attacker target known vulnerabilities for that exact version.`,
        solution: "Configure the web server to omit or generalize the Server header.",
        cweId: "200",
        wascId: "13",
        alertRef: "native-server-version",
        parameter: "Server",
        attack: server,
      }),
    );
  }
  if (page.headers["x-powered-by"]) {
    findings.push(
      makeFinding({
        alertName: "X-Powered-By Response Header",
        severity: "low",
        confidence: "high",
        url: page.url,
        description: `The X-Powered-By header discloses backend technology ("${page.headers["x-powered-by"]}") that isn't necessary for the client to function.`,
        solution: "Disable the X-Powered-By header at the framework/server level.",
        cweId: "200",
        wascId: "13",
        alertRef: "native-x-powered-by",
        parameter: "X-Powered-By",
        attack: page.headers["x-powered-by"],
      }),
    );
  }
  if (page.headers["x-aspnet-version"]) {
    findings.push(
      makeFinding({
        alertName: "X-AspNet-Version Response Header",
        severity: "low",
        confidence: "high",
        url: page.url,
        description: `The X-AspNet-Version header discloses the exact ASP.NET version ("${page.headers["x-aspnet-version"]}") in use.`,
        solution: "Disable the X-AspNet-Version header (httpRuntime enableVersionHeader=\"false\" in web.config).",
        cweId: "200",
        wascId: "13",
        alertRef: "native-x-aspnet-version",
        parameter: "X-AspNet-Version",
        attack: page.headers["x-aspnet-version"],
      }),
    );
  }
  return findings;
}

function checkSuspiciousComments(page: CrawledPage): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  const commentRegex = /<!--([\s\S]*?)-->/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = commentRegex.exec(page.body)) && count < 5) {
    const comment = match[1].trim();
    if (!comment || !SUSPICIOUS_COMMENT_KEYWORDS.test(comment)) continue;
    count++;
    findings.push(
      makeFinding({
        alertName: "Information Disclosure - Suspicious Comments",
        severity: "informational",
        confidence: "low",
        url: page.url,
        description: "An HTML comment in this page's source contains a keyword suggesting it may hold internal implementation notes not meant for a production response.",
        solution: "Remove developer comments from HTML shipped to production, or move them server-side/into source control instead.",
        cweId: "200",
        wascId: "13",
        alertRef: "native-suspicious-comment",
        evidence: comment.slice(0, 300),
        inputVector: "Response Body",
      }),
    );
  }
  return findings;
}

function checkDebugErrorDisclosure(page: CrawledPage): RawEngineFinding[] {
  for (const pattern of DEBUG_ERROR_SIGNATURES) {
    const match = page.body.match(pattern);
    if (match) {
      return [
        makeFinding({
          alertName: "Information Disclosure - Debug Error Messages",
          severity: "medium",
          confidence: "medium",
          url: page.url,
          description: "This response contains what looks like a stack trace or unhandled-exception message, which can reveal internal file paths, framework versions, or logic to an attacker.",
          solution: "Disable verbose/debug error output in production and return a generic error page instead.",
          cweId: "209",
          wascId: "13",
          alertRef: "native-debug-error",
          evidence: match[0].slice(0, 300),
          inputVector: "Response Body",
        }),
      ];
    }
  }
  return [];
}

function checkApplicationErrorDisclosure(page: CrawledPage): RawEngineFinding[] {
  if (page.status < 500) return [];
  return [
    makeFinding({
      alertName: "Application Error Disclosure",
      severity: "low",
      confidence: "medium",
      url: page.url,
      description: `This request returned an HTTP ${page.status} server error. Server error responses sometimes leak internal details and, at minimum, indicate unhandled failure paths worth investigating.`,
      solution: "Investigate the cause of the server error and ensure production error responses don't leak internal details.",
      cweId: "209",
      wascId: "13",
      alertRef: "native-app-error",
      inputVector: "Response Body",
    }),
  ];
}

function checkCacheControl(page: CrawledPage): RawEngineFinding[] {
  if (!CACHE_SENSITIVE_PATH_HINTS.test(page.url)) return [];
  const cacheControl = page.headers["cache-control"] ?? "";
  if (/no-store/i.test(cacheControl)) return [];
  return [
    makeFinding({
      alertName: "Re-examine Cache-control Directives",
      severity: "informational",
      confidence: "low",
      url: page.url,
      description: `This page's URL suggests it may show sensitive/account-specific data, but its Cache-Control header ("${cacheControl || "not set"}") does not include "no-store" - shared/browser caches could retain a copy.`,
      solution: "Set \"Cache-Control: no-store\" on responses containing sensitive or account-specific data.",
      cweId: "525",
      wascId: "13",
      alertRef: "native-cache-control",
      parameter: "Cache-Control",
      attack: cacheControl,
    }),
  ];
}

const RULES: Array<(page: CrawledPage) => RawEngineFinding[]> = [
  checkCsp,
  checkHsts,
  checkXContentTypeOptions,
  checkClickjacking,
  checkCookies,
  checkCorsMisconfig,
  checkSubresourceIntegrity,
  checkVersionDisclosure,
  checkSuspiciousComments,
  checkDebugErrorDisclosure,
  checkApplicationErrorDisclosure,
  checkCacheControl,
];

export function runPassiveScanRules(pages: CrawledPage[]): RawEngineFinding[] {
  const findings: RawEngineFinding[] = [];
  for (const page of pages) {
    for (const rule of RULES) {
      findings.push(...rule(page));
    }
  }
  return findings;
}
