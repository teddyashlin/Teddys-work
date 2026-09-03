// Shared contract between the Electron main process and the renderer UI.
// Keeping this in one place avoids the two sides drifting apart.

export type AuthType =
  | "none"
  | "basic"
  | "form"
  | "bearer"
  | "cookie"
  | "oauth";

export type ScanProfile =
  | "quick"
  | "passive"
  | "owasp-top-10"
  | "api-security"
  | "authentication"
  | "regression"
  | "full";

export type Severity = "critical" | "high" | "medium" | "low" | "informational";

export type EngineKind = "zap" | "burp" | "native";

export interface AuthConfig {
  type: AuthType;
  username?: string;
  password?: string;
  token?: string;
  cookieName?: string;
  cookieValue?: string;
  loginUrl?: string;
  /** Optional second account (Form Login only) - enables cross-account access testing (IDOR + privilege escalation) when both are provided. */
  secondaryUsername?: string;
  secondaryPassword?: string;
  /** Which of the two accounts has higher privileges (e.g. admin) - determines the direction privilege-escalation checks test. Defaults to "primary" when omitted. */
  higherPrivilegeAccount?: "primary" | "secondary";
}

export interface ScanRequest {
  targetUrl: string;
  authConfig: AuthConfig;
  scanProfile: ScanProfile;
  engine: EngineKind;
  authorizationAcknowledged: boolean;
  /** Optional OpenAPI/Swagger spec URL - when provided, every documented endpoint is added to scope before crawling, regardless of whether the crawler would ever find it by browsing. */
  apiSpecUrl?: string;
  /** Optional local project folder - when provided, its dependency manifests (package.json, requirements.txt, pom.xml) are checked against OSV.dev for known-vulnerable versions (SCA), independent of and in addition to the DAST scan against targetUrl. */
  projectPath?: string;
}

export type ScanStepId =
  | "validate-url"
  | "confirm-authorization"
  | "validate-auth"
  | "authenticate"
  | "crawl"
  | "scan"
  | "collect-findings"
  | "categorize-findings"
  | "generate-report"
  | "save-history";

export interface ScanProgressEvent {
  scanId: string;
  step: ScanStepId;
  stepLabel: string;
  percentComplete: number;
  message: string;
  level: "info" | "warn" | "error" | "success";
  timestamp: number;
}

export interface Finding {
  id: string;
  scanId: string;
  title: string;
  severity: Severity;
  confidence: "high" | "medium" | "low";
  affectedUrl: string;
  description: string;
  evidence?: string;
  remediation: string;
  owaspReference?: string;
  cweId?: string;
  cvssScore?: number;
  beginnerExplanation: string;
  learnMoreUrl?: string;
  sourceAlertId?: string;
  /** The specific request parameter/header this finding is about (e.g. "Content-Security-Policy", or a query/form field name) - mirrors ZAP's alert detail "Parameter" field. */
  parameter?: string;
  /** The exact value that triggered the finding - a header's raw value for a passive check, or the payload sent for an active one - mirrors ZAP's "Attack" field. */
  attack?: string;
  /** WASC (Web Application Security Consortium) threat classification ID, where applicable - shown alongside cweId in ZAP-style alert detail. */
  wascId?: string;
  /** Stable per-rule identifier (e.g. "10055-4" for a ZAP passive rule, or a native rule's own id) - mirrors ZAP's "Alert Reference". */
  alertReference?: string;
  /** Which scanning method produced this finding (e.g. "Passive (ZAP)", "Active (ZAP)", "Passive (Native)", "Fuzzer") - mirrors ZAP's "Source". */
  sourceEngine?: string;
  /** Where the tested value came from (e.g. "Response Header", "Response Body", "Query Parameter", "Form Field") - mirrors ZAP's "Input Vector". */
  inputVector?: string;
  status: "new" | "resolved" | "false-positive";
  /**
   * Most findings come from a scanner rule and are reported as-is
   * ("confirmed" - the default when this is undefined). A small number of
   * checks (currently: cross-user access/IDOR testing) are inherently
   * heuristic - e.g. two accounts both loading the same URL successfully
   * *might* mean broken access control, or might mean the resource is
   * legitimately shared - and are marked explicitly rather than asserted.
   */
  verificationStatus?: "confirmed" | "needs-manual-verification";
}

export interface ScanSummary {
  id: string;
  targetUrl: string;
  scanProfile: ScanProfile;
  engine: EngineKind;
  startedAt: number;
  finishedAt?: number;
  status: "running" | "completed" | "failed" | "cancelled";
  riskScore: number;
  counts: Record<Severity, number>;
  errorMessage?: string;
  /** How many distinct pages/resources the crawl actually found - lets the user see whether coverage was thin instead of just trusting the finding count. */
  pagesDiscovered: number;
  /** Authentication method used for this scan - recorded for the report's "Scope & Methodology" section. */
  authType: AuthType;
  /** OpenAPI/Swagger spec URL supplied for this scan, if any - part of the recorded scope. */
  apiSpecUrl?: string;
  /** Local project folder scanned for vulnerable dependencies (SCA), if any - part of the recorded scope. */
  projectPath?: string;
}

export interface ScanRecord extends ScanSummary {
  findings: Finding[];
}

/**
 * Controls ZAP's active scan policy (attack strength + alert threshold),
 * applied across every scan policy category. "maximum" (HIGH strength / LOW
 * threshold) finds substantially more than ZAP's own MEDIUM/MEDIUM default,
 * at the cost of a much slower scan and a larger memory footprint (more
 * payloads sent means more messages/alerts ZAP holds onto). "standard" uses
 * ZAP's own MEDIUM/MEDIUM default instead.
 */
export type ScanThoroughness = "standard" | "maximum";

export interface AppSettings {
  zapPath: string;
  zapHost: string;
  zapPort: number;
  zapApiKey: string;
  /** Path to a Nuclei executable - optional, second-opinion scanning. Left blank, Nuclei is simply skipped. */
  nucleiPath: string;
  reportOutputDir: string;
  domainAllowlist: string[];
  requireAllowlist: boolean;
  warnOnPublicTargets: boolean;
  /** Wall-clock cap on a single scan, in minutes. Guards against a hung engine or a very large target running forever - the only way to stop it otherwise is a manual Cancel. */
  maxScanDurationMinutes: number;
  /**
   * Caps the JVM heap of a ZAP process SecureProTool launches itself, via
   * -Xmx. 0 means no cap - ZAP/Java pick their own default (often several
   * GB). Has no effect on a ZAP instance the user started themselves, since
   * that process is outside our control either way.
   */
  maxZapHeapMb: number;
  /** See ScanThoroughness. Applies to every scan that runs an active scan. */
  scanThoroughness: ScanThoroughness;
}


export interface ReportPaths {
  html: string;
  json: string;
  csv: string;
  pdf: string;
}

export const SCAN_PROFILE_LABELS: Record<ScanProfile, string> = {
  quick: "Quick Scan",
  passive: "Passive Scan",
  "owasp-top-10": "OWASP Top 10",
  "api-security": "API Security",
  authentication: "Authentication Scan",
  regression: "Regression Scan",
  full: "Full Scan",
};

export const ENGINE_LABELS: Record<EngineKind, string> = {
  zap: "OWASP ZAP",
  burp: "Burp Suite",
  native: "SecureProTool Native Scanner",
};

export const AUTH_TYPE_LABELS: Record<AuthType, string> = {
  none: "No Authentication",
  basic: "Basic Authentication",
  form: "Form Login",
  bearer: "Bearer Token",
  cookie: "Session Cookie",
  oauth: "OAuth Token",
};

export const SEVERITY_ORDER: Severity[] = [
  "critical",
  "high",
  "medium",
  "low",
  "informational",
];

export const SEVERITY_COLORS: Record<Severity, string> = {
  critical: "#ef4444",
  high: "#fb923c",
  medium: "#fbbf24",
  low: "#38bdf8",
  informational: "#94a3b8",
};
