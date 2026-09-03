import type { AppSettings, ScanProfile } from "@shared";
import { ZapClient, type ZapAlert } from "./zapClient";
import { ensureZapRunning, getZapHomeDir, wasZapKilledByDiskSpace } from "./zapProcessManager";
import { checkDiskSpace, MIN_FREE_DISK_MB } from "./diskSpace";
import {
  escalateToCriticalIfNeeded,
  mapZapConfidenceToConfidence,
  mapZapRiskToSeverity,
} from "./severityMapping";
import { setUpFormAuthentication, tearDownFormAuthentication } from "./zapAuthContext";
import { runFuzzerForScan } from "./fuzzer/httpFuzzer";
import { runSessionSecurityTests } from "./sessionSecurityTester";
import { seedSitemapUrls } from "./sitemapDiscovery";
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

const PROFILES_WITH_SPIDER: ScanProfile[] = [
  "quick",
  "owasp-top-10",
  "api-security",
  "authentication",
  "regression",
  "full",
];

export class ZapEngine implements ScanEngine {
  readonly kind = "zap" as const;
  readonly displayName = "OWASP ZAP";

  private client: ZapClient;
  private formAuthContextName: string | undefined;
  private formAuthUserName: string | undefined;
  /** Timestamp right after crawl() finishes - passed to the fuzzer so POST-field discovery excludes the active scanner's own attack traffic recorded afterward. */
  private crawlCompletedAtMs: number | undefined;
  /** Findings from the fuzzer and session-security tests, which don't come from ZAP's own alert log. */
  private extraFindings: RawEngineFinding[] = [];

  constructor(private readonly settings: AppSettings) {
    this.client = new ZapClient({
      host: settings.zapHost,
      port: settings.zapPort,
      apiKey: settings.zapApiKey,
    });
  }

  async checkAvailability(): Promise<AvailabilityResult> {
    try {
      await ensureZapRunning({
        zapPath: this.settings.zapPath,
        host: this.settings.zapHost,
        port: this.settings.zapPort,
        apiKey: this.settings.zapApiKey,
        client: this.client,
        maxHeapMb: this.settings.maxZapHeapMb,
      });
      const version = await this.client.version();

      // ZAP writes its session DB and captured traffic to disk continuously
      // during a scan - a scan that starts clean on a nearly-full drive can
      // still run it down mid-scan and trigger ZAP's own disk-space watchdog
      // shutdown (see wasZapKilledByDiskSpace). Catching this before the
      // scan starts avoids burning time on a run that's likely to fail.
      const diskSpace = checkDiskSpace(getZapHomeDir());
      if (!diskSpace.ok) {
        return {
          available: false,
          message:
            `Only ${diskSpace.freeMb} MB free on this drive. OWASP ZAP writes scan data to disk ` +
            `continuously and will shut itself down mid-scan once space runs out - free up at least ` +
            `${MIN_FREE_DISK_MB} MB before scanning.`,
        };
      }

      return { available: true, message: `Connected to OWASP ZAP ${version}` };
    } catch (error) {
      return {
        available: false,
        message: error instanceof Error ? error.message : "OWASP ZAP is not reachable.",
      };
    }
  }

  /**
   * Replacer rules live on the ZAP instance itself, not the scan session, so
   * a fixed name per auth type would collide with whatever the previous scan
   * of that type left behind. Scoping the name to the scan ID guarantees
   * every scan gets a fresh rule regardless of what ran before it.
   */
  private replacerRuleName(scanId: string): string {
    return `secure-pro-tool-auth-${scanId}`;
  }

  async authenticate(ctx: ScanEngineContext): Promise<void> {
    const { authConfig } = ctx;
    await this.client.newSession(`secure-pro-tool-${ctx.scanId}`);
    const ruleName = this.replacerRuleName(ctx.scanId);

    switch (authConfig.type) {
      case "none":
        ctx.onProgress({
          step: "authenticate",
          percentComplete: 20,
          message: "No authentication required for this target.",
          level: "info",
        });
        return;
      case "basic": {
        const token = Buffer.from(
          `${authConfig.username ?? ""}:${authConfig.password ?? ""}`,
        ).toString("base64");
        await this.client.addReplacerRule(ruleName, "Authorization", `Basic ${token}`);
        break;
      }
      case "bearer":
        await this.client.addReplacerRule(
          ruleName,
          "Authorization",
          `Bearer ${authConfig.token ?? ""}`,
        );
        break;
      case "cookie":
        await this.client.addReplacerRule(
          ruleName,
          "Cookie",
          `${authConfig.cookieName ?? "session"}=${authConfig.cookieValue ?? ""}`,
        );
        break;
      case "oauth":
        await this.client.addReplacerRule(
          ruleName,
          "Authorization",
          `Bearer ${authConfig.token ?? ""}`,
        );
        break;
      case "form": {
        let setupResult: Awaited<ReturnType<typeof setUpFormAuthentication>>;
        try {
          setupResult = await setUpFormAuthentication(this.client, ctx.scanId, ctx.targetUrl, authConfig);
        } catch (error) {
          setupResult = {
            success: false,
            reason: error instanceof Error ? error.message : "unknown error",
          };
        }

        if (!setupResult.success) {
          // Verification failed (login not confirmed, or the form couldn't
          // be detected at all) - fall back to at least visiting the login
          // page so it's covered by passive checks, rather than proceeding
          // into an authenticated crawl that would just repeatedly fail to
          // log in. This is deliberate: assuming login worked was exactly
          // what previously caused ZAP to loop on failed re-authentication
          // until it hit its own abuse-prevention shutdown mid-scan.
          if (authConfig.loginUrl) {
            await this.client.accessUrl(authConfig.loginUrl).catch(() => undefined);
          }
          ctx.onProgress({
            step: "authenticate",
            percentComplete: 20,
            message: `Authenticated crawling is not available for this target: ${setupResult.reason} Only the login page itself was checked. See docs/ARCHITECTURE.md.`,
            level: "warn",
          });
          return;
        }

        this.formAuthContextName = setupResult.contextName;
        this.formAuthUserName = setupResult.userName;
        ctx.onProgress({
          step: "authenticate",
          percentComplete: 20,
          message: `Login verified via detected field "${setupResult.detectedUsernameField}" - the whole site will now be crawled as an authenticated user.`,
          level: "success",
        });
        return;
      }
      default:
        return;
    }

    ctx.onProgress({
      step: "authenticate",
      percentComplete: 20,
      message: `Authentication configured (${authConfig.type}).`,
      level: "success",
    });
  }

  /**
   * ZAP organizes what it knows about a site as a tree keyed by URL path.
   * Starting a spider/active-scan/alert-query at a specific deep page (e.g.
   * the login page, which is what most users naturally type as "Target
   * URL") only reaches that page's own descendants - siblings and ancestors
   * (a robots.txt at the root, a dashboard the login page doesn't link to)
   * are silently excluded. Confirmed live: an active scan scoped to
   * /demo/login found 34 alerts; the same scan scoped to the site's origin
   * found 41 - the missing 7 were real findings on pages outside that one
   * page's subtree. Starting everything from the origin instead fixes this
   * for the whole crawl/scan/report pipeline, not just one call site.
   */
  private siteOrigin(ctx: ScanEngineContext): string {
    return new URL(ctx.targetUrl).origin;
  }

  async crawl(ctx: ScanEngineContext): Promise<CrawlResult> {
    if (!PROFILES_WITH_SPIDER.includes(ctx.scanProfile)) {
      ctx.onProgress({
        step: "crawl",
        percentComplete: 35,
        message: "Crawl skipped for this scan profile.",
        level: "info",
      });
      return { pagesDiscovered: 0 };
    }

    if (ctx.apiSpecUrl) {
      try {
        await this.client.importOpenApiSpec(ctx.apiSpecUrl, this.siteOrigin(ctx));
        ctx.onProgress({
          step: "crawl",
          percentComplete: 22,
          message: "Imported API spec - documented endpoints added to scope before crawling.",
          level: "success",
        });
      } catch (error) {
        ctx.onProgress({
          step: "crawl",
          percentComplete: 22,
          message: `Could not import the API spec: ${error instanceof Error ? error.message : "unknown error"}`,
          level: "warn",
        });
      }
    }

    const sitemapCount = await seedSitemapUrls(this.client, this.siteOrigin(ctx), (found) =>
      ctx.onProgress({
        step: "crawl",
        percentComplete: 25,
        message: `Found a sitemap.xml with ${found} URL(s) - adding them to scope before crawling.`,
        level: "info",
      }),
    ).catch(() => 0);
    if (sitemapCount === 0) {
      ctx.onProgress({
        step: "crawl",
        percentComplete: 25,
        message: "No sitemap.xml found - relying on the crawler to discover pages.",
        level: "info",
      });
    }

    const scanId = await this.client.spiderScan(this.siteOrigin(ctx));
    await this.pollUntilComplete(
      () => this.client.spiderStatus(scanId),
      (percent) =>
        ctx.onProgress({
          step: "crawl",
          percentComplete: 25 + Math.round(percent * 0.1),
          message: `Discovering pages and links (${percent}%)...`,
          level: "info",
        }),
      ctx,
    );

    if (ctx.isCancelled()) {
      return { pagesDiscovered: await this.client.siteUrls().then((urls) => urls.length).catch(() => 0) };
    }

    // The traditional spider above only follows links present in
    // server-rendered HTML - a JavaScript-heavy site's authenticated routes
    // may never appear there at all. The AJAX Spider drives a real headless
    // browser (confirmed working live: Firefox, found real results in
    // seconds) so it can execute JS and discover client-rendered routes.
    // Reserved for profiles that already run a full active scan, so
    // Quick/Passive stay fast.
    if (PROFILES_WITH_ACTIVE_SCAN.includes(ctx.scanProfile)) {
      await this.runAjaxSpider(ctx);
    }

    const pageCount = await this.client.siteUrls().then((urls) => urls.length).catch(() => 0);
    ctx.onProgress({
      step: "crawl",
      percentComplete: 40,
      message: `Crawl complete - ${pageCount} page(s)/resource(s) discovered.`,
      level: "success",
    });
    // Recorded now, before the active scanner runs, so the fuzzer can later
    // exclude the active scanner's own attack traffic from POST-field
    // discovery (see runFuzzerForScan).
    this.crawlCompletedAtMs = Date.now();
    return { pagesDiscovered: pageCount };
  }

  private async runAjaxSpider(ctx: ScanEngineContext): Promise<void> {
    try {
      // Bounded so a single-page-app that never "finishes" crawling can't
      // run indefinitely. ZAP self-stops at this limit, which releases its
      // browser process cleanly - a bare stop() call from us mid-run does
      // not do so immediately (confirmed live), so letting ZAP stop itself
      // is deliberately preferred over polling-then-force-stopping early.
      await this.client.setAjaxSpiderMaxDurationMinutes(3);

      if (this.formAuthContextName && this.formAuthUserName) {
        await this.client.ajaxSpiderScanAsUser(
          this.formAuthContextName,
          this.formAuthUserName,
          this.siteOrigin(ctx),
        );
      } else {
        await this.client.ajaxSpiderScan(this.siteOrigin(ctx));
      }

      while (!ctx.isCancelled()) {
        const status = await this.client.ajaxSpiderStatus();
        if (status === "stopped") break;
        const found = await this.client.ajaxSpiderResultsCount().catch(() => 0);
        ctx.onProgress({
          step: "crawl",
          percentComplete: 37,
          message: `Discovering JavaScript-rendered pages (${found} found so far)...`,
          level: "info",
        });
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }

      if (ctx.isCancelled()) {
        await this.stopAjaxSpiderSafely();
      }
    } catch (error) {
      ctx.onProgress({
        step: "crawl",
        percentComplete: 37,
        message: `JavaScript-aware crawling did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
        level: "warn",
      });
    }
  }

  /**
   * Stopping does not immediately release the browser process it spawned
   * (confirmed live: geckodriver/firefox lingered briefly after stop()
   * alone). Polls for the status to actually flip to "stopped" with a
   * bounded wait, then moves on regardless either way - this app never
   * kills browser processes directly, since that risks killing a user's
   * own unrelated Firefox windows.
   */
  private async stopAjaxSpiderSafely(): Promise<void> {
    await this.client.ajaxSpiderStop().catch(() => undefined);
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const status = await this.client.ajaxSpiderStatus().catch(() => "stopped" as const);
      if (status === "stopped") return;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  async scan(ctx: ScanEngineContext): Promise<void> {
    // Passive scanning happens automatically as ZAP observes traffic from the crawl.
    await this.waitForPassiveScanToDrain(ctx);

    if (!PROFILES_WITH_ACTIVE_SCAN.includes(ctx.scanProfile)) {
      ctx.onProgress({
        step: "scan",
        percentComplete: 70,
        message: "Passive analysis complete. Active scanning skipped for this profile.",
        level: "info",
      });
      return;
    }

    await this.client.configureActiveScanPolicy(this.settings.scanThoroughness);
    ctx.onProgress({
      step: "scan",
      percentComplete: 42,
      message:
        this.settings.scanThoroughness === "maximum"
          ? "Configured scan policy for maximum thoroughness (high strength, low alert threshold)."
          : "Configured scan policy for standard thoroughness (medium strength, medium alert threshold).",
      level: "info",
    });

    // Percentages from here to the end of scan() are deliberately capped at
    // 75 - the orchestrator's own "collect-findings" step starts at 78, and
    // progress must stay monotonically increasing across steps.
    const scanId = await this.client.activeScan(this.siteOrigin(ctx));
    await this.pollUntilComplete(
      () => this.client.activeScanStatus(scanId),
      (percent) =>
        ctx.onProgress({
          step: "scan",
          percentComplete: 45 + Math.round(percent * 0.15),
          message: `Actively testing for vulnerabilities (${percent}%)...`,
          level: "info",
        }),
      ctx,
    );

    if (ctx.isCancelled()) return;

    // Automated payload fuzzing (the Burp-Intruder-equivalent) across
    // parameters ZAP's crawl already discovered - same profiles that get an
    // active scan also get this.
    ctx.onProgress({
      step: "scan",
      percentComplete: 62,
      message: "Fuzzing discovered parameters for SQL injection and XSS...",
      level: "info",
    });
    const fuzzFindings = await runFuzzerForScan(this.client, ctx, this.crawlCompletedAtMs).catch((error) => {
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
        targetUrl: this.siteOrigin(ctx),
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
        ctx.onProgress({
          step: "scan",
          percentComplete: 76,
          message: "Checking whether a second account can access the first account's pages (IDOR)...",
          level: "info",
        });
        const candidateUrls = await this.client.siteUrls().catch(() => []);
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

  /** ZAP's "sourceid" is "1" for a passive-scan rule and "2" for an active one - matches the "Passive (10055 - CSP)" / "Active (...)" style label shown in ZAP's own alert detail view. */
  private zapSourceLabel(alert: ZapAlert): string {
    const ruleTag = alert.alertRef ? ` (${alert.alertRef})` : "";
    if (alert.sourceid === "1") return `Passive (ZAP${ruleTag})`;
    if (alert.sourceid === "2") return `Active (ZAP${ruleTag})`;
    return `ZAP${ruleTag}`;
  }

  async collectFindings(ctx: ScanEngineContext): Promise<RawEngineFinding[]> {
    const alerts = await this.client.alertsForUrl(this.siteOrigin(ctx));
    const zapFindings = alerts.map((alert) => {
      const baseSeverity = mapZapRiskToSeverity(alert.risk);
      return {
        alertName: alert.alert,
        severity: escalateToCriticalIfNeeded(alert.alert, baseSeverity),
        confidence: mapZapConfidenceToConfidence(alert.confidence),
        url: alert.url,
        description: alert.description,
        evidence: alert.evidence,
        solution: alert.solution,
        reference: alert.reference,
        cweId: alert.cweid,
        sourceAlertId: alert.id ?? alert.alertRef,
        parameter: alert.param || undefined,
        attack: alert.attack || undefined,
        wascId: alert.wascid || undefined,
        alertReference: alert.alertRef,
        sourceEngine: this.zapSourceLabel(alert),
      } satisfies RawEngineFinding;
    });
    return [...zapFindings, ...this.extraFindings];
  }

  async cleanup(ctx: ScanEngineContext): Promise<void> {
    await this.client.stopAllScans().catch(() => undefined);
    await this.stopAjaxSpiderSafely().catch(() => undefined);
    // Replacer rules outlive the scan session, so remove this scan's auth
    // rule now rather than leaving credentials sitting in ZAP indefinitely.
    await this.client.removeReplacerRule(this.replacerRuleName(ctx.scanId)).catch(() => undefined);
    if (this.formAuthContextName) {
      await tearDownFormAuthentication(this.client, this.formAuthContextName).catch(() => undefined);
      this.formAuthContextName = undefined;
      this.formAuthUserName = undefined;
    }
    this.crawlCompletedAtMs = undefined;
  }

  private async waitForPassiveScanToDrain(ctx: ScanEngineContext): Promise<void> {
    const maxWaitMs = 30_000;
    const start = Date.now();
    while (Date.now() - start < maxWaitMs) {
      if (ctx.isCancelled()) return;
      const remaining = await this.client.pendingPassiveScanRecords();
      if (remaining === 0) return;
      ctx.onProgress({
        step: "scan",
        percentComplete: 40,
        message: `Waiting for passive analysis to finish (${remaining} items queued)...`,
        level: "info",
      });
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  private async pollUntilComplete(
    getStatus: () => Promise<number>,
    onPercent: (percent: number) => void,
    ctx: ScanEngineContext,
  ): Promise<void> {
    while (true) {
      if (ctx.isCancelled()) return;
      let percent: number;
      try {
        percent = await getStatus();
      } catch (error) {
        // A bare connection failure here gives no hint why ZAP went away -
        // check its own log for the specific disk-space shutdown signature
        // (see wasZapKilledByDiskSpace) before falling back to the
        // underlying error, which is usually a generic "lost connection".
        if (wasZapKilledByDiskSpace()) {
          throw new Error(
            "OWASP ZAP ran out of disk space mid-scan and shut itself down to avoid corrupting its " +
              "session data. Free up disk space on this drive, then try the scan again.",
          );
        }
        throw error;
      }
      onPercent(Math.min(100, Math.max(0, percent)));
      if (percent >= 100) return;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}
