import type { Finding, ScanProfile, ScanRecord, Severity } from "@shared";
import { AUTH_TYPE_LABELS, ENGINE_LABELS, SCAN_PROFILE_LABELS, SEVERITY_COLORS, SEVERITY_ORDER } from "@shared";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function severityBadge(severity: Severity): string {
  const color = SEVERITY_COLORS[severity];
  return `<span style="background:${color}22;color:${color};border:1px solid ${color};padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;text-transform:uppercase;">${severity}</span>`;
}

function verificationBadge(finding: Finding): string {
  if (finding.verificationStatus !== "needs-manual-verification") return "";
  return `<span style="background:#f4b23d22;color:#f4b23d;border:1px solid #f4b23d;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600;margin-left:8px;">NEEDS MANUAL VERIFICATION</span>`;
}

const PROFILE_LIMITATIONS: Record<ScanProfile, string> = {
  quick: "This Quick Scan performs a fast, shallow pass focused on the most common high-impact issues. It does not exhaustively test every discovered endpoint or input - run a Full Scan for deeper coverage.",
  passive: "This Passive Scan only observes traffic and never sends attack payloads. It cannot detect issues that require active testing, such as injection flaws confirmed by manipulating requests and observing responses.",
  "owasp-top-10": "Coverage is scoped to the OWASP Top 10 vulnerability categories and does not include every possible vulnerability class outside that list.",
  "api-security": "Coverage is scoped to endpoints discovered via the supplied API specification and/or crawling. Undocumented or \"shadow\" endpoints not reachable through the site's UI or spec may be missed.",
  authentication: "This profile focuses specifically on session-handling and authentication weaknesses (fixation, cross-account access, privilege escalation). Unrelated vulnerability classes receive lighter coverage.",
  regression: "This Regression Scan re-tests previously known finding locations plus a baseline pass. It is not a substitute for a Full Scan after significant application changes.",
  full: "This Full Scan performs the deepest available automated pass across the discovered attack surface, but automated tooling still cannot fully replace a manual penetration test for business-logic flaws.",
};

function scopeSection(scan: ScanRecord): string {
  const authLabel = AUTH_TYPE_LABELS[scan.authType] ?? scan.authType;
  const items = [
    `<li><strong>Target:</strong> ${escapeHtml(scan.targetUrl)}</li>`,
    `<li><strong>Scan Profile:</strong> ${escapeHtml(SCAN_PROFILE_LABELS[scan.scanProfile] ?? scan.scanProfile)}</li>`,
    `<li><strong>Engine:</strong> ${escapeHtml(ENGINE_LABELS[scan.engine])}</li>`,
    `<li><strong>Authentication Method:</strong> ${escapeHtml(authLabel)}</li>`,
  ];
  if (scan.apiSpecUrl) {
    items.push(`<li><strong>API Specification Provided:</strong> ${escapeHtml(scan.apiSpecUrl)}</li>`);
  }
  if (scan.projectPath) {
    items.push(`<li><strong>Dependency Scan (SCA) Source:</strong> ${escapeHtml(scan.projectPath)}</li>`);
  }
  return `
    <h2 style="font-size:18px;border-bottom:1px solid #2a2f3a;padding-bottom:8px;">Scope &amp; Methodology</h2>
    <ul style="color:#cfd4dd;margin-top:8px;">${items.join("")}</ul>`;
}

function limitationsSection(scan: ScanRecord): string {
  return `
    <h2 style="font-size:18px;border-bottom:1px solid #2a2f3a;padding-bottom:8px;margin-top:32px;">Limitations &amp; What Wasn't Tested</h2>
    <p style="color:#cfd4dd;">${escapeHtml(PROFILE_LIMITATIONS[scan.scanProfile] ?? "")}</p>
    <p style="color:#cfd4dd;">
      Automated dynamic scanning cannot guarantee complete coverage. It does not reliably detect business-logic
      flaws, cannot exercise every application state or user workflow, and should be complemented with manual
      testing and source code review for high-assurance environments.
    </p>`;
}

function detailRow(label: string, value: string | undefined): string {
  if (!value) return "";
  return `<tr><td style="color:#7d8698;padding:4px 8px 4px 0;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td><td style="color:#cfd4dd;padding:4px 0;word-break:break-all;">${escapeHtml(value)}</td></tr>`;
}

function findingCard(finding: Finding): string {
  return `
    <div style="border:1px solid #2a2f3a;border-radius:10px;padding:20px;margin-bottom:16px;background:#161a22;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <h3 style="margin:0;color:#eef1f6;font-size:16px;">${escapeHtml(finding.title)}</h3>
        <span>${severityBadge(finding.severity)}${verificationBadge(finding)}</span>
      </div>
      <p style="color:#aab2c0;margin:6px 0;"><strong>Affected URL:</strong> ${escapeHtml(finding.affectedUrl)}</p>
      <p style="color:#cfd4dd;margin:10px 0;">${escapeHtml(finding.beginnerExplanation)}</p>
      <details style="margin:10px 0;color:#aab2c0;">
        <summary style="cursor:pointer;color:#8fb8ff;">Technical description</summary>
        <p>${escapeHtml(finding.description)}</p>
        ${finding.evidence ? `<pre style="white-space:pre-wrap;background:#0f1115;padding:10px;border-radius:6px;">${escapeHtml(finding.evidence)}</pre>` : ""}
        <table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px;">
          <tbody>
            ${detailRow("Parameter", finding.parameter)}
            ${finding.attack ? `<tr><td style="color:#7d8698;padding:4px 8px 4px 0;vertical-align:top;white-space:nowrap;">Attack</td><td style="color:#cfd4dd;padding:4px 0;word-break:break-all;"><code>${escapeHtml(finding.attack)}</code></td></tr>` : ""}
            ${detailRow("WASC ID", finding.wascId)}
            ${detailRow("Source", finding.sourceEngine)}
            ${detailRow("Alert Reference", finding.alertReference)}
            ${detailRow("Input Vector", finding.inputVector)}
          </tbody>
        </table>
      </details>
      <p style="color:#cfd4dd;margin:6px 0;"><strong>Suggested remediation:</strong> ${escapeHtml(finding.remediation)}</p>
      <p style="color:#7d8698;margin:6px 0;font-size:13px;">
        ${finding.owaspReference ? `OWASP: ${escapeHtml(finding.owaspReference)} &nbsp;·&nbsp;` : ""}
        ${finding.cweId ? `CWE: ${escapeHtml(finding.cweId)} &nbsp;·&nbsp;` : ""}
        CVSS: ${finding.cvssScore != null ? finding.cvssScore.toFixed(1) : "Not available"}
        ${finding.learnMoreUrl ? ` &nbsp;·&nbsp; <a href="${escapeHtml(finding.learnMoreUrl)}" style="color:#8fb8ff;">Learn more</a>` : ""}
      </p>
    </div>`;
}

export function buildHtmlReport(scan: ScanRecord): string {
  const grouped = SEVERITY_ORDER.map((severity) => ({
    severity,
    findings: scan.findings.filter((f) => f.severity === severity),
  })).filter((group) => group.findings.length > 0);

  const affectedUrls = Array.from(new Set(scan.findings.map((f) => f.affectedUrl)));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>SecureProTool Report - ${escapeHtml(scan.targetUrl)}</title>
</head>
<body style="margin:0;background:#0f1115;font-family:'Segoe UI',system-ui,sans-serif;color:#eef1f6;">
  <div style="max-width:900px;margin:0 auto;padding:32px 24px 64px;">
    <h1 style="font-size:24px;margin-bottom:4px;">SecureProTool Security Assessment Report</h1>
    <p style="color:#7d8698;margin-top:0;">Generated ${new Date().toLocaleString()}</p>

    <h2 style="font-size:18px;border-bottom:1px solid #2a2f3a;padding-bottom:8px;">Executive Summary</h2>
    <p style="color:#cfd4dd;">
      A ${escapeHtml(scan.scanProfile)} scan of <strong>${escapeHtml(scan.targetUrl)}</strong> was performed using
      ${escapeHtml(ENGINE_LABELS[scan.engine])} on ${new Date(scan.startedAt).toLocaleString()}.
      The scan identified <strong>${scan.findings.length}</strong> finding(s) across ${SEVERITY_ORDER.filter((s) => scan.counts[s] > 0).length} severity level(s).
      This tool is intended only for systems the tester owns or has explicit authorization to assess.
    </p>

    ${scopeSection(scan)}

    <div style="display:flex;gap:16px;margin:20px 0;flex-wrap:wrap;">
      <div style="background:#161a22;border:1px solid #2a2f3a;border-radius:10px;padding:16px 24px;">
        <div style="font-size:12px;color:#7d8698;text-transform:uppercase;">Risk Score</div>
        <div style="font-size:28px;font-weight:700;">${scan.riskScore}/100</div>
      </div>
      <div style="background:#161a22;border:1px solid #2a2f3a;border-radius:10px;padding:16px 24px;">
        <div style="font-size:12px;color:#7d8698;text-transform:uppercase;">Pages Crawled</div>
        <div style="font-size:28px;font-weight:700;">${scan.pagesDiscovered}</div>
      </div>
      ${SEVERITY_ORDER.map(
        (severity) => `
      <div style="background:#161a22;border:1px solid #2a2f3a;border-radius:10px;padding:16px 24px;">
        <div style="font-size:12px;color:${SEVERITY_COLORS[severity]};text-transform:uppercase;">${severity}</div>
        <div style="font-size:28px;font-weight:700;">${scan.counts[severity]}</div>
      </div>`,
      ).join("")}
    </div>

    <h2 style="font-size:18px;border-bottom:1px solid #2a2f3a;padding-bottom:8px;">Affected URLs</h2>
    <ul style="color:#cfd4dd;">
      ${affectedUrls.map((url) => `<li>${escapeHtml(url)}</li>`).join("") || "<li>None</li>"}
    </ul>

    ${grouped
      .map(
        (group) => `
    <h2 style="font-size:18px;border-bottom:1px solid #2a2f3a;padding-bottom:8px;margin-top:32px;">
      ${group.severity.toUpperCase()} Findings (${group.findings.length})
    </h2>
    ${group.findings.map(findingCard).join("")}`,
      )
      .join("")}

    ${scan.findings.length === 0 ? `<p style="color:#8fd19e;">No findings were identified for this scan profile.</p>` : ""}

    ${limitationsSection(scan)}

    <p style="color:#4d5566;font-size:12px;margin-top:48px;border-top:1px solid #2a2f3a;padding-top:16px;">
      Generated locally by SecureProTool. No data in this report was sent to any third-party or cloud service.
    </p>
  </div>
</body>
</html>`;
}
