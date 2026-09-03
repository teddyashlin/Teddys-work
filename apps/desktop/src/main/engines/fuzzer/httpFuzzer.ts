import { randomUUID } from "node:crypto";
import type { Severity } from "@shared";
import type { RawEngineFinding, ScanEngineContext } from "../types";
import type { ZapClient, ZapMessage } from "../zapClient";
import { establishSession } from "../authHeaders";
import {
  MAX_FUZZ_TARGETS,
  PATH_TRAVERSAL_SIGNATURES,
  REQUEST_DELAY_MS,
  SQL_ERROR_SIGNATURES,
  TIME_BASED_THRESHOLD_MS,
  buildCommandInjectionPayloads,
  buildPathTraversalPayloads,
  buildSqlInjectionPayloads,
  buildXssPayloads,
  type FuzzPayload,
  type FuzzVulnClass,
} from "./payloads";

export interface GetFuzzTarget {
  method: "GET";
  url: string;
  paramName: string;
  originalValue: string;
}

export interface PostFuzzTarget {
  method: "POST";
  /** The form's action URL - where the mutated request is sent. */
  url: string;
  paramName: string;
  originalValue: string;
  /** Every other field observed on the same submission, sent unchanged alongside the mutated one. */
  otherFields: Record<string, string>;
}

export type FuzzTarget = GetFuzzTarget | PostFuzzTarget;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Pulls candidate GET fuzz targets from ZAP's already-crawled site tree. */
export function discoverFuzzTargets(
  urls: string[],
  scopeOrigin: string,
  maxTargets: number = MAX_FUZZ_TARGETS,
): GetFuzzTarget[] {
  const targets: GetFuzzTarget[] = [];
  const seen = new Set<string>();

  for (const rawUrl of urls) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      continue;
    }
    if (parsed.origin !== scopeOrigin) continue;

    for (const [paramName, originalValue] of parsed.searchParams.entries()) {
      const dedupeKey = `${parsed.pathname}::${paramName}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      targets.push({ method: "GET", url: rawUrl, paramName, originalValue });
      if (targets.length >= maxTargets) return targets;
    }
  }
  return targets;
}

/** Parses the request line + Host header of a ZAP history entry - request lines are sometimes recorded with a relative path rather than an absolute URL. */
function parseRequestLine(requestHeader: string): { method: string; url: string } | null {
  const lines = requestHeader.split(/\r\n|\n/);
  const requestLineMatch = lines[0]?.match(/^(\S+)\s+(\S+)\s+HTTP/);
  if (!requestLineMatch) return null;
  const [, method, rawUrl] = requestLineMatch;
  if (/^https?:\/\//i.test(rawUrl)) return { method, url: rawUrl };

  const hostLine = lines.find((line) => /^host:/i.test(line));
  const host = hostLine?.slice(hostLine.indexOf(":") + 1).trim();
  if (!host) return null;
  return { method, url: `https://${host}${rawUrl}` };
}

function parseFormUrlEncodedBody(body: string): Record<string, string> {
  const fields: Record<string, string> = {};
  if (!body) return fields;
  try {
    for (const [key, value] of new URLSearchParams(body).entries()) {
      fields[key] = value;
    }
  } catch {
    // Not form-urlencoded (multipart, JSON, etc.) - out of scope for this pass.
  }
  return fields;
}

/**
 * Pure extraction from already-fetched ZAP history entries - split out from
 * the paginated fetch loop below for testability.
 *
 * `beforeTimestampMs`, when provided, excludes any message recorded at or
 * after that time. ZAP's HTTP history includes every request *it* makes
 * too - the active scanner's own injection-test traffic - not just organic
 * requests from the crawl. Without this cutoff, a scan against a real
 * target was observed picking up the active scanner's own attack payloads
 * (e.g. a classloader-manipulation probe string, a PHP exec() payload) as
 * if they were real POST form field names, and then wastefully "fuzzing"
 * those nonexistent fields. Passing the crawl's completion time here
 * excludes all of that without losing real coverage, since every genuine
 * form the traditional/AJAX spider can reach is already visited during
 * crawl(), strictly before this cutoff.
 */
export function extractPostTargetsFromMessages(
  messages: ZapMessage[],
  scopeOrigin: string,
  seen: Set<string>,
  maxTargets: number,
  beforeTimestampMs?: number,
): PostFuzzTarget[] {
  const targets: PostFuzzTarget[] = [];
  for (const message of messages) {
    if (beforeTimestampMs !== undefined && message.timestamp !== undefined) {
      const messageTimestamp = Number(message.timestamp);
      if (!Number.isNaN(messageTimestamp) && messageTimestamp >= beforeTimestampMs) continue;
    }

    const parsed = parseRequestLine(message.requestHeader);
    if (!parsed || parsed.method !== "POST") continue;

    let url: URL;
    try {
      url = new URL(parsed.url);
    } catch {
      continue;
    }
    if (url.origin !== scopeOrigin) continue;

    const fields = parseFormUrlEncodedBody(message.requestBody);
    for (const [paramName, originalValue] of Object.entries(fields)) {
      const dedupeKey = `${url.pathname}::${paramName}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const otherFields = { ...fields };
      delete otherFields[paramName];
      targets.push({ method: "POST", url: url.toString(), paramName, originalValue, otherFields });
      if (targets.length >= maxTargets) return targets;
    }
  }
  return targets;
}

/** Pages through ZAP's HTTP history to discover POST form submissions - GET targets come from the site tree, but forms only show up in history since siteUrls() has no concept of a request body. */
export async function discoverPostTargets(
  client: ZapClient,
  scopeOrigin: string,
  maxTargets: number = MAX_FUZZ_TARGETS,
  beforeTimestampMs?: number,
): Promise<PostFuzzTarget[]> {
  const seen = new Set<string>();
  const targets: PostFuzzTarget[] = [];
  const pageSize = 50;
  const maxPages = 20; // hard cap - bounds total history scanned regardless of site size

  for (let page = 0; page < maxPages; page++) {
    const messages = await client.messagesForSite(scopeOrigin, page * pageSize, pageSize).catch(() => []);
    if (messages.length === 0) break;
    targets.push(
      ...extractPostTargetsFromMessages(messages, scopeOrigin, seen, maxTargets - targets.length, beforeTimestampMs),
    );
    if (targets.length >= maxTargets || messages.length < pageSize) break;
  }
  return targets;
}

/** True only if the marker appears in an actual injected tag/handler context, not merely present as HTML-encoded (safe) text. */
export function isPayloadReflectedUnescaped(responseBody: string, marker: string): boolean {
  const escapedMarker = escapeRegExp(marker);
  const encodedNearby = new RegExp(`&lt;[^&]{0,40}${escapedMarker}`, "i");
  if (encodedNearby.test(responseBody)) return false;

  const rawIndicator = new RegExp(
    `(<script[^>]*>[^<]*${escapedMarker}|onerror\\s*=\\s*[^ >]*${escapedMarker}|onload\\s*=\\s*[^ >]*${escapedMarker})`,
    "i",
  );
  return rawIndicator.test(responseBody);
}

export function findSqlErrorSignature(responseBody: string): string | null {
  for (const pattern of SQL_ERROR_SIGNATURES) {
    if (pattern.test(responseBody)) return pattern.source;
  }
  return null;
}

function buildMutatedUrl(target: GetFuzzTarget, value: string): string {
  const url = new URL(target.url);
  url.searchParams.set(target.paramName, value);
  return url.toString();
}

function targetLocationLabel(target: FuzzTarget): string {
  return target.method === "GET"
    ? `"${target.paramName}" query parameter`
    : `"${target.paramName}" form field (POST)`;
}

/** Where a finding should point a human to look - the mutated URL for GET, the form's action URL for POST (the payload isn't visible in a POST URL). */
function targetReportUrl(target: FuzzTarget, mutatedValue: string): string {
  return target.method === "GET" ? buildMutatedUrl(target, mutatedValue) : target.url;
}

function buildFinding(
  alertName: string,
  severity: Severity,
  confidence: "high" | "medium" | "low",
  target: FuzzTarget,
  reportUrl: string,
  payloadValue: string,
  evidence: string,
): RawEngineFinding {
  return {
    alertName,
    severity,
    confidence,
    url: reportUrl,
    description: `Automated fuzzing of the ${targetLocationLabel(target)} produced a result consistent with this vulnerability. Payload used: ${payloadValue}`,
    evidence: evidence.slice(0, 500),
    parameter: target.paramName,
    attack: payloadValue,
    sourceEngine: "Active (Fuzzer)",
    inputVector: target.method === "GET" ? "Query Parameter" : "Form Field (POST)",
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface TimedResponse {
  body: string;
  elapsedMs: number;
}

async function timedFetch(
  url: string,
  headers: Record<string, string>,
  init?: { method: "POST"; body: string },
): Promise<TimedResponse | null> {
  const start = Date.now();
  try {
    const response = await fetch(url, {
      headers: init ? { ...headers, "Content-Type": "application/x-www-form-urlencoded" } : headers,
      redirect: "follow",
      ...(init ? { method: init.method, body: init.body } : {}),
    });
    const body = await response.text();
    return { body, elapsedMs: Date.now() - start };
  } catch {
    return null;
  }
}

/** Sends one fuzz attempt - GET mutates the query string, POST resends the full form body with one field swapped. */
function sendFuzzAttempt(
  target: FuzzTarget,
  value: string,
  headers: Record<string, string>,
): Promise<TimedResponse | null> {
  if (target.method === "GET") {
    return timedFetch(buildMutatedUrl(target, value), headers);
  }
  const body = new URLSearchParams({ ...target.otherFields, [target.paramName]: value }).toString();
  return timedFetch(target.url, headers, { method: "POST", body });
}

export interface FuzzProgress {
  onProgress: (message: string, percentWithinStage: number) => void;
  isCancelled: () => boolean;
}

export async function runHttpFuzzer(
  targets: FuzzTarget[],
  vulnClasses: FuzzVulnClass[],
  headers: Record<string, string>,
  progress: FuzzProgress,
): Promise<RawEngineFinding[]> {
  const findings: RawEngineFinding[] = [];
  if (targets.length === 0) return findings;

  const marker = `sptxss${randomUUID().slice(0, 8)}`;
  const payloads: FuzzPayload[] = [
    ...(vulnClasses.includes("sql-injection") ? buildSqlInjectionPayloads() : []),
    ...(vulnClasses.includes("xss") ? buildXssPayloads(marker) : []),
    ...(vulnClasses.includes("command-injection") ? buildCommandInjectionPayloads(marker) : []),
    ...(vulnClasses.includes("path-traversal") ? buildPathTraversalPayloads() : []),
  ];

  for (let i = 0; i < targets.length; i++) {
    if (progress.isCancelled()) break;
    const target = targets[i];
    progress.onProgress(
      `Fuzzing ${targetLocationLabel(target)} (${i + 1}/${targets.length})...`,
      Math.round(((i + 1) / targets.length) * 100),
    );

    const baseline = await sendFuzzAttempt(target, target.originalValue, headers);
    if (!baseline) continue;
    const baselineHasSqlError = findSqlErrorSignature(baseline.body) !== null;

    for (const payload of payloads) {
      if (progress.isCancelled()) break;
      await sleep(REQUEST_DELAY_MS);

      const result = await sendFuzzAttempt(target, payload.value, headers);
      if (!result) continue;
      const reportUrl = targetReportUrl(target, payload.value);

      if (payload.vulnClass === "xss" && isPayloadReflectedUnescaped(result.body, marker)) {
        findings.push(
          buildFinding(
            "Cross Site Scripting (Automated Fuzzer)",
            "high",
            "high",
            target,
            reportUrl,
            payload.value,
            `Payload marker "${marker}" was reflected unescaped in the response.`,
          ),
        );
        continue;
      }

      if (payload.vulnClass === "command-injection") {
        // A hit means the marker text showed up on its own - i.e. the shell
        // metacharacters were consumed/executed by a real shell rather than
        // merely echoed back verbatim as harmless input (which would still
        // contain the full payload string, marker included, unchanged).
        if (result.body.includes(marker) && !result.body.includes(payload.value)) {
          findings.push(
            buildFinding(
              "OS Command Injection (Automated Fuzzer)",
              "critical",
              "medium",
              target,
              reportUrl,
              payload.value,
              `Marker "${marker}" appeared in the response without the literal payload text, consistent with shell metacharacters being executed.`,
            ),
          );
        }
        continue;
      }

      if (payload.vulnClass === "path-traversal") {
        const signature = PATH_TRAVERSAL_SIGNATURES.find((pattern) => pattern.test(result.body));
        if (signature) {
          findings.push(
            buildFinding(
              "Path Traversal (Automated Fuzzer)",
              "critical",
              "high",
              target,
              reportUrl,
              payload.value,
              `File-content signature matched: /${signature.source}/`,
            ),
          );
        }
        continue;
      }

      if (payload.vulnClass === "sql-injection" && payload.technique === "error-based") {
        const signature = findSqlErrorSignature(result.body);
        if (signature && !baselineHasSqlError) {
          findings.push(
            buildFinding(
              "SQL Injection (Automated Fuzzer)",
              "critical",
              "high",
              target,
              reportUrl,
              payload.value,
              `Database error signature matched: /${signature}/i`,
            ),
          );
        }
        continue;
      }

      if (payload.vulnClass === "sql-injection" && payload.technique === "time-based") {
        const delta = result.elapsedMs - baseline.elapsedMs;
        if (delta < TIME_BASED_THRESHOLD_MS) continue;

        // Repeater-style re-verification: replay the ORIGINAL (non-delaying)
        // value and require the delay to disappear before confirming, so a
        // one-off slow response isn't mistaken for a real injection.
        await sleep(REQUEST_DELAY_MS);
        const reverify = await sendFuzzAttempt(target, target.originalValue, headers);
        if (reverify && result.elapsedMs - reverify.elapsedMs >= TIME_BASED_THRESHOLD_MS) {
          findings.push(
            buildFinding(
              "SQL Injection - Time-Based Blind (Automated Fuzzer)",
              "critical",
              "medium",
              target,
              reportUrl,
              payload.value,
              `Response time ${result.elapsedMs}ms vs baseline ${baseline.elapsedMs}ms and re-verification ${reverify.elapsedMs}ms.`,
            ),
          );
        }
      }
    }
  }

  return findings;
}

/**
 * Entry point wired into ZapEngine.scan() - discovers GET and POST targets
 * from ZAP's crawl history and runs the fuzzer against them.
 *
 * `crawlCompletedAtMs` should be the timestamp right after crawl() finished
 * (before the active scanner starts) - passed through to discoverPostTargets
 * so POST field discovery only considers organic crawl traffic, not the
 * active scanner's own attack requests that happen afterward. See
 * extractPostTargetsFromMessages() for why this matters.
 */
export async function runFuzzerForScan(
  client: ZapClient,
  ctx: ScanEngineContext,
  crawlCompletedAtMs?: number,
): Promise<RawEngineFinding[]> {
  const scopeOrigin = new URL(ctx.targetUrl).origin;
  const urls = await client.siteUrls().catch(() => []);
  const getTargets = discoverFuzzTargets(urls, scopeOrigin);

  const remainingBudget = Math.max(0, MAX_FUZZ_TARGETS - getTargets.length);
  const postTargets =
    remainingBudget > 0
      ? await discoverPostTargets(client, scopeOrigin, remainingBudget, crawlCompletedAtMs).catch(() => [])
      : [];

  const targets: FuzzTarget[] = [...getTargets, ...postTargets];
  if (targets.length === 0) return [];

  const session = await establishSession(ctx.authConfig);

  return runHttpFuzzer(targets, ["sql-injection", "xss", "command-injection", "path-traversal"], session.headers, {
    isCancelled: ctx.isCancelled,
    // Stays within the 62-71 budget ZapEngine.scan() allots to the fuzzing
    // stage, so progress keeps increasing monotonically across the whole scan.
    onProgress: (message, percent) =>
      ctx.onProgress({
        step: "scan",
        percentComplete: 62 + Math.round(percent * 0.09),
        message: `[Fuzzer] ${message}`,
        level: "info",
      }),
  });
}
