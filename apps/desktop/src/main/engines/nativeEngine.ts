import type { AppSettings, ScanProfile } from "@shared";
import { establishSession } from "./authHeaders";
import { crawlSite, type CrawledPage, type DiscoveredForm } from "./nativeCrawler";
import { runPassiveScanRules } from "./passiveScanRules";
import {
  discoverFuzzTargets,
  runHttpFuzzer,
  type FuzzTarget,
  type PostFuzzTarget,
} from "./fuzzer/httpFuzzer";
import { MAX_FUZZ_TARGETS } from "./fuzzer/payloads";
import { runSessionSecurityTests } from "./sessionSecurityTester";
import { runIdorTests } from "./idorTester";
import { runPrivilegeEscalationTests } from "./privilegeEscalationTester";
import { runNuclei } from "./nucleiEngine";
import type {
  AvailabilityResult,
  CrawlResult,
  RawEngineFinding,
  ScanEngine,
  ScanEngineContext,
} from "./types";

const PROFILES_WITH_SESSION_SECURITY_TESTS: ScanProfile[] = ["authentication", "full"];

const PROFILES_WITH_ACTIVE_SCAN: ScanProfile[] = [
  "owasp-top-10",
  "api-security",
  "authentication",
  "regression",
  "full",
];

/** Same dedupe-by-pathname-and-field-name approach as extractPostTargetsFromMessages in httpFuzzer.ts, but reading form markup the native crawler already extracted instead of ZAP's HTTP history. */
function discoverPostTargetsFromForms(
  forms: DiscoveredForm[],
  scopeOrigin: string,
  maxTargets: number,
): PostFuzzTarget[] {
  const targets: PostFuzzTarget[] = [];
  const seen = new Set<string>();
  for (const form of forms) {
    if (form.method !== "POST") continue;
    let url: URL;
    try {
      url = new URL(form.actionUrl);
    } catch {
      continue;
    }
    if (url.origin !== scopeOrigin) continue;

    for (const [paramName, originalValue] of Object.entries(form.fields)) {
      const dedupeKey = `${url.pathname}::${paramName}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const otherFields = { ...form.fields };
      delete otherFields[paramName];
      targets.push({ method: "POST", url: url.toString(), paramName, originalValue, otherFields });
      if (targets.length >= maxTargets) return targets;
    }
  }
  return targets;
}

/**
 * ZAP-free scan engine: crawls with a plain same-origin link/form walker
 * (nativeCrawler.ts), runs the native passive-scan rule engine over every
 * response fetched, then reuses the same fuzzer/session-security/IDOR/
 * privilege-escalation/Nuclei checks ZapEngine already runs (all of those
 * were already engine-independent - they talk to the target directly, not
 * through ZAP's proxy). No external process is spawned at all.
 */
export class NativeEngine implements ScanEngine {
  readonly kind = "native" as const;
  readonly displayName = "SecureProTool Native Scanner";

  private sessionHeaders: Record<string, string> = {};
  private crawledPages: CrawledPage[] = [];
  private discoveredForms: DiscoveredForm[] = [];
  private extraFindings: RawEngineFinding[] = [];

  constructor(private readonly settings: AppSettings) {}

  async checkAvailability(): Promise<AvailabilityResult> {
    return {
      available: true,
      message: "Using SecureProTool's native scanner - no external ZAP/Burp process required.",
    };
  }

  private siteOrigin(ctx: ScanEngineContext): string {
    return new URL(ctx.targetUrl).origin;
  }

  async authenticate(ctx: ScanEngineContext): Promise<void> {
    if (ctx.authConfig.type === "none") {
      ctx.onProgress({
        step: "authenticate",
        percentComplete: 20,
        message: "No authentication required for this target.",
        level: "info",
      });
      return;
    }

    // Pass targetUrl as verifyUrl so establishSession actually re-checks the
    // resulting cookie against the target, instead of just trusting that a
    // login POST returning *some* Set-Cookie means it worked - a rejected
    // login can still hand back a fresh anonymous/anti-forgery cookie, which
    // would otherwise look identical to a real one here.
    const session = await establishSession(ctx.authConfig, ctx.targetUrl);
    this.sessionHeaders = session.headers;

    if (ctx.authConfig.type !== "form") {
      ctx.onProgress({
        step: "authenticate",
        percentComplete: 20,
        message: `Authentication configured (${ctx.authConfig.type}).`,
        level: "success",
      });
      return;
    }

    if (!session.headers.Cookie) {
      ctx.onProgress({
        step: "authenticate",
        percentComplete: 20,
        message:
          "Could not log in: no login form was detected on the target URL, or the login request never returned a session cookie. " +
          "Crawling will continue unauthenticated, so findings will mostly just reflect the logged-out/login page. See docs/ARCHITECTURE.md.",
        level: "warn",
      });
      return;
    }

    if (session.verified === false) {
      ctx.onProgress({
        step: "authenticate",
        percentComplete: 20,
        message:
          "Login was submitted and a cookie was returned, but re-checking the target URL afterward still shows a login page (or an unauthorized redirect) - " +
          "the credentials may be wrong, or this login needs something the automatic form-login detector can't replicate (2FA, CAPTCHA, SSO, a JS-computed field). " +
          "Crawling will continue with this cookie regardless, but expect findings to mostly reflect the unauthenticated/unauthorized page rather than real content.",
        level: "warn",
      });
      return;
    }

    ctx.onProgress({
      step: "authenticate",
      percentComplete: 20,
      message: "Login verified - the site will now be crawled as an authenticated user.",
      level: "success",
    });
  }

  async crawl(ctx: ScanEngineContext): Promise<CrawlResult> {
    const reauthenticate =
      ctx.authConfig.type === "form"
        ? async () => {
            const session = await establishSession(ctx.authConfig, ctx.targetUrl);
            if (!session.headers.Cookie) return null;
            this.sessionHeaders = session.headers;
            ctx.onProgress({
              step: "crawl",
              percentComplete: 30,
              message: "Detected a logged-out page mid-crawl - re-authenticated and continuing.",
              level: "warn",
            });
            return session.headers;
          }
        : undefined;

    const result = await crawlSite(
      [this.siteOrigin(ctx), ctx.targetUrl],
      this.sessionHeaders,
      ctx.isCancelled,
      (pagesVisited) => {
        ctx.onProgress({
          step: "crawl",
          percentComplete: Math.min(40, 25 + Math.round(pagesVisited / 5)),
          message: `Discovering pages and links (${pagesVisited} fetched)...`,
          level: "info",
        });
      },
      reauthenticate,
    );
    this.crawledPages = result.pages;
    this.discoveredForms = result.forms;
    ctx.onProgress({
      step: "crawl",
      percentComplete: 40,
      message: `Crawl complete - ${result.pages.length} page(s)/resource(s) discovered.`,
      level: "success",
    });
    return { pagesDiscovered: result.pages.length };
  }

  async scan(ctx: ScanEngineContext): Promise<void> {
    ctx.onProgress({
      step: "scan",
      percentComplete: 45,
      message: "Running passive security checks (headers, cookies, CSP)...",
      level: "info",
    });
    const passiveFindings = runPassiveScanRules(this.crawledPages);
    this.extraFindings.push(...passiveFindings);
    ctx.onProgress({
      step: "scan",
      percentComplete: 55,
      message: `Passive checks found ${passiveFindings.length} issue(s).`,
      level: passiveFindings.length > 0 ? "warn" : "success",
    });

    if (!PROFILES_WITH_ACTIVE_SCAN.includes(ctx.scanProfile)) {
      ctx.onProgress({
        step: "scan",
        percentComplete: 70,
        message: "Passive analysis complete. Active testing skipped for this profile.",
        level: "info",
      });
      return;
    }
    if (ctx.isCancelled()) return;

    const scopeOrigin = this.siteOrigin(ctx);
    const getTargets = discoverFuzzTargets(this.crawledPages.map((p) => p.url), scopeOrigin);
    const remainingBudget = Math.max(0, MAX_FUZZ_TARGETS - getTargets.length);
    const postTargets = discoverPostTargetsFromForms(this.discoveredForms, scopeOrigin, remainingBudget);
    const targets: FuzzTarget[] = [...getTargets, ...postTargets];

    ctx.onProgress({
      step: "scan",
      percentComplete: 62,
      message: `Fuzzing ${targets.length} discovered parameter(s) for SQL injection and XSS...`,
      level: "info",
    });
    const fuzzFindings = await runHttpFuzzer(
      targets,
      ["sql-injection", "xss", "command-injection", "path-traversal"],
      this.sessionHeaders,
      {
        isCancelled: ctx.isCancelled,
        onProgress: (message, percent) =>
          ctx.onProgress({
            step: "scan",
            percentComplete: 62 + Math.round(percent * 0.09),
            message: `[Fuzzer] ${message}`,
            level: "info",
          }),
      },
    ).catch((error) => {
      ctx.onProgress({
        step: "scan",
        percentComplete: 62,
        message: `Fuzzer did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
        level: "warn",
      });
      return [];
    });
    this.extraFindings.push(...fuzzFindings);
    ctx.onProgress({
      step: "scan",
      percentComplete: 71,
      message: `Fuzzer found ${fuzzFindings.length} potential issue(s).`,
      level: fuzzFindings.length > 0 ? "warn" : "success",
    });

    if (ctx.isCancelled()) return;

    if (this.settings.nucleiPath) {
      ctx.onProgress({
        step: "scan",
        percentComplete: 71,
        message: "Running Nuclei as a second opinion...",
        level: "info",
      });
      const nucleiFindings = await runNuclei({
        nucleiPath: this.settings.nucleiPath,
        targetUrl: scopeOrigin,
        authConfig: ctx.authConfig,
        onInfo: (message) =>
          ctx.onProgress({ step: "scan", percentComplete: 71, message: `[Nuclei] ${message}`, level: "info" }),
      }).catch((error) => {
        ctx.onProgress({
          step: "scan",
          percentComplete: 71,
          message: `Nuclei did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
          level: "warn",
        });
        return [];
      });
      this.extraFindings.push(...nucleiFindings);
      ctx.onProgress({
        step: "scan",
        percentComplete: 71,
        message: `Nuclei found ${nucleiFindings.length} potential issue(s).`,
        level: nucleiFindings.length > 0 ? "warn" : "success",
      });
    }

    if (ctx.isCancelled()) return;

    if (PROFILES_WITH_SESSION_SECURITY_TESTS.includes(ctx.scanProfile)) {
      ctx.onProgress({
        step: "scan",
        percentComplete: 72,
        message: "Running session security checks (fixation, logout reuse, token tampering)...",
        level: "info",
      });
      const sessionFindings = await runSessionSecurityTests({
        authConfig: ctx.authConfig,
        targetUrl: ctx.targetUrl,
        onInfo: (message) =>
          ctx.onProgress({ step: "scan", percentComplete: 73, message: `[Session] ${message}`, level: "info" }),
      }).catch((error) => {
        ctx.onProgress({
          step: "scan",
          percentComplete: 73,
          message: `Session security checks did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
          level: "warn",
        });
        return [];
      });
      this.extraFindings.push(...sessionFindings);
      ctx.onProgress({
        step: "scan",
        percentComplete: 75,
        message: `Session security checks found ${sessionFindings.length} issue(s).`,
        level: sessionFindings.length > 0 ? "warn" : "success",
      });

      if (ctx.authConfig.secondaryUsername && ctx.authConfig.secondaryPassword) {
        const candidateUrls = this.crawledPages.map((p) => p.url);
        ctx.onProgress({
          step: "scan",
          percentComplete: 76,
          message: "Checking whether a second account can access the first account's pages (IDOR)...",
          level: "info",
        });
        const idorFindings = await runIdorTests({
          authConfig: ctx.authConfig,
          targetUrl: ctx.targetUrl,
          candidateUrls,
          onInfo: (message) =>
            ctx.onProgress({ step: "scan", percentComplete: 76, message: `[IDOR] ${message}`, level: "info" }),
        }).catch((error) => {
          ctx.onProgress({
            step: "scan",
            percentComplete: 76,
            message: `Cross-user access check did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
            level: "warn",
          });
          return [];
        });
        this.extraFindings.push(...idorFindings);
        ctx.onProgress({
          step: "scan",
          percentComplete: 77,
          message: `Cross-user access check found ${idorFindings.length} URL(s) needing manual verification.`,
          level: idorFindings.length > 0 ? "warn" : "success",
        });

        ctx.onProgress({
          step: "scan",
          percentComplete: 77,
          message: "Checking whether the lower-privileged account can reach admin-only pages (privilege escalation)...",
          level: "info",
        });
        const privEscFindings = await runPrivilegeEscalationTests({
          authConfig: ctx.authConfig,
          targetUrl: ctx.targetUrl,
          candidateUrls,
          onInfo: (message) =>
            ctx.onProgress({ step: "scan", percentComplete: 77, message: `[Privilege] ${message}`, level: "info" }),
        }).catch((error) => {
          ctx.onProgress({
            step: "scan",
            percentComplete: 77,
            message: `Privilege escalation check did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
            level: "warn",
          });
          return [];
        });
        this.extraFindings.push(...privEscFindings);
        ctx.onProgress({
          step: "scan",
          percentComplete: 77,
          message: `Privilege escalation check found ${privEscFindings.length} issue(s) needing manual verification.`,
          level: privEscFindings.length > 0 ? "warn" : "success",
        });
      }
    }
  }

  async collectFindings(): Promise<RawEngineFinding[]> {
    return this.extraFindings;
  }

  async cleanup(): Promise<void> {
    this.crawledPages = [];
    this.discoveredForms = [];
    this.extraFindings = [];
    this.sessionHeaders = {};
  }
}
