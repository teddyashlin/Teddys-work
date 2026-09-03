import type { AuthConfig, EngineKind, ScanProfile, ScanStepId, Severity } from "@shared";

export interface EngineProgressUpdate {
  step: ScanStepId;
  percentComplete: number;
  message: string;
  level: "info" | "warn" | "error" | "success";
}

export interface RawEngineFinding {
  alertName: string;
  severity: Severity;
  confidence: "high" | "medium" | "low";
  url: string;
  description: string;
  evidence?: string;
  solution?: string;
  reference?: string;
  cweId?: string;
  sourceAlertId?: string;
  verificationStatus?: "confirmed" | "needs-manual-verification";
  /** See Finding.parameter in @shared - carried through as-is by toFinding(). */
  parameter?: string;
  /** See Finding.attack in @shared. */
  attack?: string;
  /** See Finding.wascId in @shared. */
  wascId?: string;
  /** See Finding.alertReference in @shared. */
  alertReference?: string;
  /** See Finding.sourceEngine in @shared. */
  sourceEngine?: string;
  /** See Finding.inputVector in @shared. */
  inputVector?: string;
}

export interface ScanEngineContext {
  scanId: string;
  targetUrl: string;
  authConfig: AuthConfig;
  scanProfile: ScanProfile;
  apiSpecUrl?: string;
  onProgress: (update: EngineProgressUpdate) => void;
  isCancelled: () => boolean;
}

export interface AvailabilityResult {
  available: boolean;
  message: string;
}

export interface CrawlResult {
  pagesDiscovered: number;
}

/**
 * Every scan engine (ZAP today, Burp in the future) implements this so the
 * orchestrator never has to know which one it's driving.
 */
export interface ScanEngine {
  readonly kind: EngineKind;
  readonly displayName: string;
  checkAvailability(): Promise<AvailabilityResult>;
  authenticate(ctx: ScanEngineContext): Promise<void>;
  crawl(ctx: ScanEngineContext): Promise<CrawlResult>;
  scan(ctx: ScanEngineContext): Promise<void>;
  collectFindings(ctx: ScanEngineContext): Promise<RawEngineFinding[]>;
  cleanup(ctx: ScanEngineContext): Promise<void>;
}
