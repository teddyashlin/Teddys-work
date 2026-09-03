import { randomUUID } from "node:crypto";
import type {
  AppSettings,
  Finding,
  ScanProgressEvent,
  ScanRequest,
  ScanStepId,
  ScanSummary,
} from "@shared";
import { BurpEngine } from "../engines/burpEngine";
import { ZapEngine } from "../engines/zapEngine";
import { NativeEngine } from "../engines/nativeEngine";
import { runDependencyScan } from "../engines/dependencyScanner";
import type { RawEngineFinding, ScanEngine, ScanEngineContext } from "../engines/types";
import { CredentialVault, redactAuthConfig } from "./credentialVault";
import { explainAlert } from "./knowledgeBase/lookup";
import { categorizeFindings, calculateRiskScore } from "./riskScoring";
import { insertFindings, insertScan, updateScan } from "./db/scanRepository";
import { isHostAllowlisted, validateTargetUrl } from "../util/urlValidation";

const STEP_LABELS: Record<ScanStepId, string> = {
  "validate-url": "Validating target URL",
  "confirm-authorization": "Confirming authorization",
  "validate-auth": "Validating authentication details",
  authenticate: "Authenticating to the application",
  crawl: "Crawling the application",
  scan: "Running security checks",
  "collect-findings": "Collecting findings",
  "categorize-findings": "Categorizing findings by severity",
  "generate-report": "Generating report",
  "save-history": "Saving scan history",
};

interface ActiveScan {
  cancelled: boolean;
  timedOut: boolean;
}

export class ScanOrchestrator {
  private activeScans = new Map<string, ActiveScan>();

  constructor(
    private readonly getSettings: () => AppSettings,
    private readonly emitProgress: (event: ScanProgressEvent) => void,
    private readonly generateReports: (scanId: string) => Promise<void>,
  ) {}

  cancelScan(scanId: string): void {
    const scan = this.activeScans.get(scanId);
    if (scan) scan.cancelled = true;
  }

  async startScan(request: ScanRequest): Promise<{ scanId: string }> {
    // ZAP's Forced User Mode and active-scan policy are global to the ZAP
    // process, not scoped per scan (unlike the replacer rules and auth
    // contexts, which are correctly scan-ID-scoped). Running two scans at
    // once against the same engine would silently corrupt each other's
    // state instead of failing loudly, so refuse outright rather than let
    // that happen.
    if (this.activeScans.size > 0) {
      throw new Error(
        "A scan is already running. Wait for it to finish or cancel it before starting another - " +
          "the scan engine's state is shared and can't safely run two scans at once.",
      );
    }

    const scanId = randomUUID();
    this.activeScans.set(scanId, { cancelled: false, timedOut: false });

    const summary: ScanSummary = {
      id: scanId,
      targetUrl: request.targetUrl,
      scanProfile: request.scanProfile,
      engine: request.engine,
      startedAt: Date.now(),
      status: "running",
      riskScore: 0,
      counts: {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0,
        informational: 0,
      },
      pagesDiscovered: 0,
      authType: request.authConfig.type,
      apiSpecUrl: request.apiSpecUrl || undefined,
      projectPath: request.projectPath || undefined,
    };
    insertScan(summary);

    // Runs asynchronously - the caller gets the scanId immediately and
    // follows along via progress events, matching the UI's live-progress screen.
    void this.runWorkflow(scanId, request, summary);

    return { scanId };
  }

  private emit(
    scanId: string,
    step: ScanStepId,
    percentComplete: number,
    message: string,
    level: ScanProgressEvent["level"] = "info",
  ): void {
    this.emitProgress({
      scanId,
      step,
      stepLabel: STEP_LABELS[step],
      percentComplete,
      message,
      level,
      timestamp: Date.now(),
    });
  }

  private isCancelled(scanId: string): boolean {
    return this.activeScans.get(scanId)?.cancelled ?? false;
  }

  private async runWorkflow(
    scanId: string,
    request: ScanRequest,
    summary: ScanSummary,
  ): Promise<void> {
    const vault = new CredentialVault();
    let engine: ScanEngine | undefined;
    let engineContext: ScanEngineContext | undefined;

    // Wall-clock cap: a hung ZAP instance or an unusually large target could
    // otherwise poll forever - only a manual Cancel existed before this.
    // Setting `cancelled` re-uses the exact same stop mechanism the engines
    // already check on every poll iteration (ctx.isCancelled()), so this
    // takes effect within one poll cycle, not just at the next workflow step.
    const maxDurationMs = Math.max(1, this.getSettings().maxScanDurationMinutes) * 60_000;
    const watchdog = setTimeout(() => {
      const active = this.activeScans.get(scanId);
      if (active) {
        active.cancelled = true;
        active.timedOut = true;
      }
    }, maxDurationMs);

    try {
      const settings = this.getSettings();

      // Step 1: validate URL
      const urlResult = validateTargetUrl(request.targetUrl);
      if (!urlResult.valid || !urlResult.normalizedUrl || !urlResult.hostname) {
        throw new Error(urlResult.reason ?? "Invalid target URL.");
      }
      this.emit(scanId, "validate-url", 5, `Target confirmed: ${urlResult.normalizedUrl}`, "success");

      // Step 2: confirm authorization (server-side re-check, not just a UI checkbox)
      if (!request.authorizationAcknowledged) {
        throw new Error("You must confirm you are authorized to test this target.");
      }
      if (settings.requireAllowlist) {
        if (!isHostAllowlisted(urlResult.hostname, settings.domainAllowlist)) {
          throw new Error(
            `${urlResult.hostname} is not on the approved domain allowlist. Add it in Settings before scanning.`,
          );
        }
      }
      if (urlResult.isPrivateOrLocal) {
        this.emit(scanId, "confirm-authorization", 8, "Target is a local/private address.", "info");
      } else if (settings.warnOnPublicTargets) {
        this.emit(
          scanId,
          "confirm-authorization",
          8,
          "Target is a public internet address - proceeding on your confirmed authorization.",
          "warn",
        );
      }

      // Step 3: validate auth config shape
      this.validateAuthConfig(request);
      this.emit(scanId, "validate-auth", 12, "Authentication details look valid.", "success");

      engine =
        request.engine === "zap"
          ? new ZapEngine(settings)
          : request.engine === "native"
            ? new NativeEngine(settings)
            : new BurpEngine();
      const availability = await engine.checkAvailability();
      if (!availability.available) {
        throw new Error(availability.message);
      }
      this.emit(scanId, "validate-auth", 15, availability.message, "success");

      vault.lock(request.authConfig);
      engineContext = {
        scanId,
        targetUrl: urlResult.normalizedUrl,
        authConfig: vault.unlock(request.authConfig),
        scanProfile: request.scanProfile,
        apiSpecUrl: request.apiSpecUrl || undefined,
        onProgress: (update: { step: ScanStepId; percentComplete: number; message: string; level: ScanProgressEvent["level"] }) =>
          this.emit(scanId, update.step, update.percentComplete, update.message, update.level),
        isCancelled: () => this.isCancelled(scanId),
      };

      // Step 4: authenticate
      await engine.authenticate(engineContext);
      if (this.isCancelled(scanId)) return this.finishCancelled(scanId, summary);

      // Step 5: crawl
      const crawlResult = await engine.crawl(engineContext);
      if (this.isCancelled(scanId)) return this.finishCancelled(scanId, summary);

      // Step 6: scan
      await engine.scan(engineContext);
      if (this.isCancelled(scanId)) return this.finishCancelled(scanId, summary);

      // Step 6.5: dependency scan (SCA) - entirely independent of the DAST
      // flow above: it never touches targetUrl, only reads manifest files
      // from an optionally-provided local project folder and checks them
      // against OSV.dev. Runs regardless of scan profile/engine, since it
      // answers a different question ("do my dependencies have a known
      // CVE") than the rest of the pipeline ("is my running app
      // exploitable") - a thin site with zero DAST findings can still have
      // a critical vulnerable dependency, and vice versa.
      let dependencyFindings: RawEngineFinding[] = [];
      if (request.projectPath) {
        dependencyFindings = await runDependencyScan({
          projectPath: request.projectPath,
          onInfo: (message) => this.emit(scanId, "scan", 78, `[Dependencies] ${message}`, "info"),
        }).catch((error) => {
          this.emit(
            scanId,
            "scan",
            78,
            `Dependency scan did not complete: ${error instanceof Error ? error.message : "unknown error"}`,
            "warn",
          );
          return [];
        });
      }

      // Step 7: collect findings
      this.emit(scanId, "collect-findings", 78, "Retrieving findings from the scan engine...");
      const rawFindings = [...(await engine.collectFindings(engineContext)), ...dependencyFindings];
      const findings = rawFindings.map((raw) => this.toFinding(scanId, raw));
      this.emit(scanId, "collect-findings", 85, `Collected ${findings.length} findings.`, "success");

      // Step 8: categorize
      const counts = categorizeFindings(findings);
      const riskScore = calculateRiskScore(findings);
      this.emit(
        scanId,
        "categorize-findings",
        88,
        `Risk score ${riskScore}/100 - ${counts.critical} critical, ${counts.high} high, ${counts.medium} medium, ${counts.low} low.`,
        "success",
      );

      insertFindings(findings);

      const finishedSummary: ScanSummary = {
        ...summary,
        finishedAt: Date.now(),
        status: "completed",
        riskScore,
        counts,
        pagesDiscovered: crawlResult.pagesDiscovered,
      };
      updateScan(finishedSummary);

      // Step 9: generate report
      this.emit(scanId, "generate-report", 93, "Generating HTML and JSON reports...");
      await this.generateReports(scanId);
      this.emit(scanId, "generate-report", 97, "Reports generated.", "success");

      // Step 10: save history (already persisted incrementally; this is the final confirmation)
      this.emit(scanId, "save-history", 100, "Scan complete. Saved to history.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error during scan.";
      // Redact before this ever reaches stderr/a future crash reporter - the
      // request being logged for debugging is exactly the object that
      // carries the target's live credentials.
      console.error(
        `[scan:${scanId}] failed: ${message}`,
        JSON.stringify({
          targetUrl: request.targetUrl,
          scanProfile: request.scanProfile,
          engine: request.engine,
          authConfig: redactAuthConfig(request.authConfig),
        }),
      );
      updateScan({ ...summary, finishedAt: Date.now(), status: "failed", errorMessage: message });
      this.emit(scanId, "save-history", 100, message, "error");
    } finally {
      // Runs on every path - success, failure, or cancellation - so an
      // engine that got as far as authenticate() always gets a chance to
      // release anything it set up (e.g. ZAP replacer auth rules), instead
      // of leaking state that would break the next scan.
      clearTimeout(watchdog);
      if (engine && engineContext) {
        await engine.cleanup(engineContext).catch(() => undefined);
      }
      vault.dispose();
      this.activeScans.delete(scanId);
    }
  }

  private finishCancelled(scanId: string, summary: ScanSummary): void {
    const timedOut = this.activeScans.get(scanId)?.timedOut ?? false;
    updateScan({ ...summary, finishedAt: Date.now(), status: "cancelled" });
    const message = timedOut
      ? `Scan stopped automatically after exceeding the maximum scan duration (${this.getSettings().maxScanDurationMinutes} minutes). Increase this limit in Settings if the target legitimately needs more time.`
      : "Scan cancelled by user.";
    this.emit(scanId, "save-history", 100, message, "warn");
  }

  private validateAuthConfig(request: ScanRequest): void {
    const { authConfig } = request;
    switch (authConfig.type) {
      case "basic":
      case "form":
        if (!authConfig.username || !authConfig.password) {
          throw new Error("Username and password are required for this authentication type.");
        }
        break;
      case "bearer":
      case "oauth":
        if (!authConfig.token) {
          throw new Error("A token is required for this authentication type.");
        }
        break;
      case "cookie":
        if (!authConfig.cookieName || !authConfig.cookieValue) {
          throw new Error("A cookie name and value are required for session cookie authentication.");
        }
        break;
      case "none":
        break;
    }
  }

  private toFinding(scanId: string, raw: RawEngineFinding): Finding {
    const knowledge = explainAlert(raw.alertName);
    return {
      id: randomUUID(),
      scanId,
      title: raw.alertName || knowledge.title,
      severity: raw.severity,
      confidence: raw.confidence,
      affectedUrl: raw.url,
      description: raw.description,
      evidence: raw.evidence,
      remediation: raw.solution || knowledge.remediation,
      owaspReference: knowledge.owaspReference,
      cweId: raw.cweId || knowledge.cweId || undefined,
      beginnerExplanation: knowledge.beginnerExplanation,
      learnMoreUrl: knowledge.learnMoreUrl,
      sourceAlertId: raw.sourceAlertId,
      parameter: raw.parameter,
      attack: raw.attack,
      wascId: raw.wascId,
      alertReference: raw.alertReference,
      sourceEngine: raw.sourceEngine,
      inputVector: raw.inputVector,
      status: "new",
      verificationStatus: raw.verificationStatus,
    };
  }
}
