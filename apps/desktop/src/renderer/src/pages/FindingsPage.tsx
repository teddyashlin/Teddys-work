import { useEffect, useState } from "react";
import type { Finding, ReportPaths, ScanRecord, Severity } from "@shared";
import { SEVERITY_COLORS, SEVERITY_ORDER } from "@shared";
import { Button } from "../components/Button";
import { SeverityPill } from "../components/SeverityPill";
import { SeverityPieChart } from "../components/SeverityPieChart";
import { useAppStore } from "../state/store";

interface Props {
  scanId: string;
}

type ReportFormat = keyof ReportPaths;
const ALL_FORMATS: ReportFormat[] = ["html", "json", "csv", "pdf"];

export function FindingsPage({ scanId }: Props) {
  const navigate = useAppStore((s) => s.navigate);
  const [scan, setScan] = useState<ScanRecord | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [formats, setFormats] = useState<ReportFormat[]>(["html", "pdf"]);
  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [visibleSeverities, setVisibleSeverities] = useState<Set<Severity>>(new Set(SEVERITY_ORDER));

  useEffect(() => {
    window.secureProTool.history.get(scanId).then(setScan);
  }, [scanId]);

  if (!scan) {
    return <p className="page-subtitle">Loading scan results...</p>;
  }

  function toggleFormat(format: ReportFormat) {
    setFormats((prev) => (prev.includes(format) ? prev.filter((f) => f !== format) : [...prev, format]));
  }

  function toggleSeverity(severity: Severity) {
    setVisibleSeverities((prev) => {
      const next = new Set(prev);
      if (next.has(severity)) next.delete(severity);
      else next.add(severity);
      return next;
    });
  }

  const filteredFindings = scan.findings.filter((f) => visibleSeverities.has(f.severity));

  async function handleGenerateReport() {
    if (!scan) return;
    setGenerating(true);
    setStatusMessage(null);
    try {
      const paths = await window.secureProTool.reports.generate(scan.id, formats);
      const firstPath = Object.values(paths)[0];
      if (firstPath) await window.secureProTool.reports.openInFolder(firstPath);
      setStatusMessage("Report generated and opened in your file browser.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to generate report.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleUpdateFindingStatus(findingId: string, status: Finding["status"]) {
    const updated = await window.secureProTool.findings.updateStatus(scan!.id, findingId, status);
    if (updated) setScan(updated);
  }

  return (
    <div>
      <div className="page-title">Findings</div>
      <p className="page-subtitle" style={{ wordBreak: "break-all" }}>
        {scan.targetUrl} &middot; {new Date(scan.startedAt).toLocaleString()}
      </p>
      {scan.findings.some((f) => f.status !== "new") && (
        <p className="field-hint" style={{ marginTop: -8, marginBottom: 16 }}>
          Risk score and severity counts reflect only findings still marked "Open". Resolved and false-positive
          findings remain visible below but no longer count toward risk.
        </p>
      )}

      <div className="two-col" style={{ marginBottom: 24 }}>
        <div>
          <div className="stat-grid">
            <div className="stat-tile">
              <div className="stat-tile-label">Risk Score</div>
              <div className="stat-tile-value">{scan.riskScore}</div>
            </div>
            <div className="stat-tile">
              <div className="stat-tile-label">Pages Crawled</div>
              <div className="stat-tile-value">{scan.pagesDiscovered}</div>
            </div>
            {SEVERITY_ORDER.map((severity) => (
              <div className="stat-tile" key={severity}>
                <div className="stat-tile-label">{severity}</div>
                <div className="stat-tile-value">{scan.counts[severity]}</div>
              </div>
            ))}
          </div>

          <div className="card">
            <h3 style={{ marginTop: 0 }}>Generate Report</h3>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginBottom: 16 }}>
              {ALL_FORMATS.map((format) => (
                <label key={format} className="checkbox-row" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={formats.includes(format)}
                    onChange={() => toggleFormat(format)}
                  />
                  {format.toUpperCase()}
                </label>
              ))}
            </div>
            <Button variant="primary" onClick={handleGenerateReport} disabled={generating || formats.length === 0}>
              {generating ? "Generating..." : "Generate Report"}
            </Button>
            {statusMessage && (
              <p className="field-hint" style={{ marginTop: 12 }}>
                {statusMessage}
              </p>
            )}
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <h3 style={{ marginTop: 0, alignSelf: "flex-start" }}>Findings by Severity</h3>
          <SeverityPieChart counts={scan.counts} />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Details</h3>
        {scan.findings.length === 0 ? (
          <p style={{ color: "var(--success)" }}>No findings were identified for this scan.</p>
        ) : (
          <>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
              {SEVERITY_ORDER.map((severity) => {
                const active = visibleSeverities.has(severity);
                const color = SEVERITY_COLORS[severity];
                return (
                  <button
                    key={severity}
                    type="button"
                    onClick={() => toggleSeverity(severity)}
                    style={{
                      cursor: "pointer",
                      textTransform: "uppercase",
                      fontSize: 12,
                      fontWeight: 600,
                      padding: "4px 12px",
                      borderRadius: 999,
                      border: `1px solid ${color}`,
                      background: active ? `${color}22` : "transparent",
                      color: active ? color : "var(--text-muted)",
                      opacity: active ? 1 : 0.6,
                    }}
                  >
                    {severity} ({scan.counts[severity]})
                  </button>
                );
              })}
            </div>
            {filteredFindings.length === 0 ? (
              <p className="page-subtitle">No findings match the selected severities.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Issue</th>
                    <th>Severity</th>
                    <th>Status</th>
                    <th>Affected URL</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFindings.map((finding) => (
                    <FindingRow
                      key={finding.id}
                      finding={finding}
                      expanded={expandedId === finding.id}
                      onToggle={() => setExpandedId(expandedId === finding.id ? null : finding.id)}
                      onUpdateStatus={(status) => handleUpdateFindingStatus(finding.id, status)}
                    />
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>

      <div className="button-row">
        <Button variant="secondary" onClick={() => navigate({ name: "history" })}>
          Back to History
        </Button>
      </div>
    </div>
  );
}

function FindingStatusBadge({ status }: { status: Finding["status"] }) {
  if (status === "resolved") {
    return <span className="badge badge-success">Resolved</span>;
  }
  if (status === "false-positive") {
    return (
      <span className="badge" style={{ color: "var(--text-muted)", border: "1px solid var(--border-subtle)" }}>
        False Positive
      </span>
    );
  }
  return (
    <span className="badge" style={{ color: "var(--text-muted)", border: "1px solid var(--border-subtle)" }}>
      Open
    </span>
  );
}

function FindingRow({
  finding,
  expanded,
  onToggle,
  onUpdateStatus,
}: {
  finding: Finding;
  expanded: boolean;
  onToggle: () => void;
  onUpdateStatus: (status: Finding["status"]) => void;
}) {
  return (
    <>
      <tr onClick={onToggle} style={{ cursor: "pointer" }}>
        <td style={{ color: "var(--text-primary)", fontWeight: 600 }}>
          {finding.title}
          {finding.verificationStatus === "needs-manual-verification" && (
            <span
              className="badge"
              style={{
                marginLeft: 8,
                fontSize: 11,
                color: "var(--warn)",
                border: "1px solid var(--warn)",
                background: "transparent",
              }}
            >
              Needs Manual Verification
            </span>
          )}
        </td>
        <td>
          <SeverityPill severity={finding.severity} />
        </td>
        <td>
          <FindingStatusBadge status={finding.status} />
        </td>
        <td style={{ wordBreak: "break-all" }}>{finding.affectedUrl}</td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={4} style={{ background: "var(--bg-panel-raised)" }}>
            <p>
              <strong>Explanation:</strong> {finding.beginnerExplanation}
            </p>
            <p>
              <strong>Recommendation:</strong> {finding.remediation}
            </p>
            <table style={{ width: "100%", fontSize: 13, marginBottom: 8 }}>
              <tbody>
                {finding.parameter && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>Parameter</td>
                    <td style={{ wordBreak: "break-all" }}>{finding.parameter}</td>
                  </tr>
                )}
                {finding.attack && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>Attack</td>
                    <td style={{ wordBreak: "break-all" }}>
                      <code>{finding.attack}</code>
                    </td>
                  </tr>
                )}
                {finding.wascId && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>WASC ID</td>
                    <td>{finding.wascId}</td>
                  </tr>
                )}
                {finding.sourceEngine && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>Source</td>
                    <td>{finding.sourceEngine}</td>
                  </tr>
                )}
                {finding.alertReference && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>
                      Alert Reference
                    </td>
                    <td>{finding.alertReference}</td>
                  </tr>
                )}
                {finding.inputVector && (
                  <tr>
                    <td style={{ color: "var(--text-muted)", paddingRight: 12, whiteSpace: "nowrap" }}>
                      Input Vector
                    </td>
                    <td>{finding.inputVector}</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p style={{ color: "var(--text-muted)", fontSize: 12 }}>
              {finding.cvssScore !== undefined && <>CVSS: {finding.cvssScore.toFixed(1)} &nbsp;·&nbsp; </>}
              {finding.owaspReference && <>OWASP: {finding.owaspReference} &nbsp;·&nbsp; </>}
              {finding.cweId && <>CWE: {finding.cweId} &nbsp;·&nbsp; </>}
              {finding.learnMoreUrl && (
                <a href={finding.learnMoreUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>
                  Learn more
                </a>
              )}
            </p>
            <div className="button-row" onClick={(e) => e.stopPropagation()}>
              {finding.status === "new" ? (
                <>
                  <Button variant="secondary" onClick={() => onUpdateStatus("resolved")}>
                    Mark Resolved
                  </Button>
                  <Button variant="secondary" onClick={() => onUpdateStatus("false-positive")}>
                    Mark False Positive
                  </Button>
                </>
              ) : (
                <Button variant="secondary" onClick={() => onUpdateStatus("new")}>
                  Reopen
                </Button>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
