import { useState } from "react";
import type { AuthConfig, AuthType, EngineKind, ScanProfile } from "@shared";
import { AUTH_TYPE_LABELS, ENGINE_LABELS, SCAN_PROFILE_LABELS } from "@shared";
import { Button } from "../components/Button";
import { AuthorizationModal } from "../components/AuthorizationModal";
import { useAppStore } from "../state/store";

const AUTH_TYPES = Object.keys(AUTH_TYPE_LABELS) as AuthType[];
const SCAN_PROFILES = Object.keys(SCAN_PROFILE_LABELS) as ScanProfile[];

const ENGINE_OPTIONS: EngineKind[] = ["native", "zap", "burp"];

const ENGINE_DESCRIPTIONS: Record<EngineKind, string> = {
  native: "Built-in scanner - no separate install needed. Passive checks, crawling, and fuzzing run directly.",
  zap: "Drives a locally installed/running OWASP ZAP for its passive + active scan engine. Requires ZAP set up in Settings.",
  burp: "Not currently available - Burp's scan automation requires a paid Pro/Enterprise license.",
};

const SCAN_PROFILE_DESCRIPTIONS: Record<ScanProfile, string> = {
  quick: "Fast pass, top risks only",
  passive: "Read-only, zero risk",
  "owasp-top-10": "Industry baseline",
  "api-security": "OpenAPI-driven checks",
  authentication: "Session & token abuse",
  regression: "Re-check past findings",
  full: "Everything, deepest pass",
};

function isLikelyPublicTarget(url: string): boolean {
  const normalized = url.toLowerCase();
  return (
    !!normalized &&
    !normalized.includes("localhost") &&
    !normalized.includes("127.0.0.1") &&
    !normalized.includes(".local") &&
    !normalized.includes("192.168.") &&
    !normalized.includes("10.")
  );
}

export function HomePage() {
  const navigate = useAppStore((s) => s.navigate);

  const [targetUrl, setTargetUrl] = useState("");
  const [authType, setAuthType] = useState<AuthType>("none");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [cookieName, setCookieName] = useState("session");
  const [cookieValue, setCookieValue] = useState("");
  const [loginUrl, setLoginUrl] = useState("");
  const [apiSpecUrl, setApiSpecUrl] = useState("");
  const [projectPath, setProjectPath] = useState("");
  const [testIdor, setTestIdor] = useState(false);
  const [secondaryUsername, setSecondaryUsername] = useState("");
  const [secondaryPassword, setSecondaryPassword] = useState("");
  const [higherPrivilegeAccount, setHigherPrivilegeAccount] = useState<"primary" | "secondary">("primary");
  const [scanProfile, setScanProfile] = useState<ScanProfile>("quick");
  const [engine, setEngine] = useState<EngineKind>("native");
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  function buildAuthConfig(): AuthConfig {
    switch (authType) {
      case "basic":
        return { type: authType, username, password, loginUrl: loginUrl || undefined };
      case "form":
        return {
          type: authType,
          username,
          password,
          loginUrl: loginUrl || undefined,
          ...(testIdor && secondaryUsername && secondaryPassword
            ? { secondaryUsername, secondaryPassword, higherPrivilegeAccount }
            : {}),
        };
      case "bearer":
      case "oauth":
        return { type: authType, token };
      case "cookie":
        return { type: authType, cookieName, cookieValue };
      default:
        return { type: "none" };
    }
  }

  async function handleChooseProjectFolder() {
    const dir = await window.secureProTool.settings.chooseDirectory();
    if (dir) setProjectPath(dir);
  }

  function handleStartClick() {
    setError(null);
    if (!targetUrl.trim()) {
      setError("Please enter a target URL before starting a scan.");
      return;
    }
    setShowAuthModal(true);
  }

  async function handleConfirmStart() {
    setShowAuthModal(false);
    setStarting(true);
    setError(null);
    try {
      const { scanId } = await window.secureProTool.scans.start({
        targetUrl,
        authConfig: buildAuthConfig(),
        scanProfile,
        engine,
        authorizationAcknowledged: true,
        apiSpecUrl: apiSpecUrl.trim() || undefined,
        projectPath: projectPath.trim() || undefined,
      });
      navigate({ name: "progress", scanId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start scan.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div>
      <div className="page-title">Start a Security Scan</div>
      <p className="page-subtitle">
        Enter a website you own or are authorized to test, choose a scan profile, and click Start Scan.
      </p>

      <div className="two-col">
        <div className="card">
          <div className="field-group">
            <label className="field-label" htmlFor="target-url">
              Target URL
            </label>
            <input
              id="target-url"
              className="field-input"
              placeholder="https://your-app.example.com"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Authentication Type</label>
            <div className="segmented" role="tablist" aria-label="Authentication type">
              {AUTH_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={authType === type}
                  className={`seg${authType === type ? " active" : ""}`}
                  onClick={() => setAuthType(type)}
                >
                  {AUTH_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          {(authType === "basic" || authType === "form") && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="username">
                  Username
                </label>
                <input
                  id="username"
                  className="field-input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  className="field-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="off"
                />
                <div className="field-hint">
                  Encrypted immediately and never written to disk in plain text.
                </div>
              </div>
              {authType === "form" && (
                <>
                  <div className="field-group">
                    <label className="field-label" htmlFor="login-url">
                      Login Page URL
                    </label>
                    <input
                      id="login-url"
                      className="field-input"
                      placeholder="https://your-app.example.com/login"
                      value={loginUrl}
                      onChange={(e) => setLoginUrl(e.target.value)}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={testIdor}
                        onChange={(e) => setTestIdor(e.target.checked)}
                      />
                      Also test cross-account access control (IDOR &amp; privilege escalation)
                    </label>
                    <div className="field-hint">
                      Logs in as a second account and checks whether it can access the first account's
                      data (IDOR), and whether a lower-privileged account can reach admin-only pages -
                      directly, or by copying a role/permission cookie from the higher-privileged
                      session. Optional - leave unchecked to skip.
                    </div>
                  </div>

                  {testIdor && (
                    <>
                      <div className="field-group">
                        <label className="field-label" htmlFor="secondary-username">
                          Second Account Username
                        </label>
                        <input
                          id="secondary-username"
                          className="field-input"
                          value={secondaryUsername}
                          onChange={(e) => setSecondaryUsername(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="secondary-password">
                          Second Account Password
                        </label>
                        <input
                          id="secondary-password"
                          type="password"
                          className="field-input"
                          value={secondaryPassword}
                          onChange={(e) => setSecondaryPassword(e.target.value)}
                          autoComplete="off"
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label" htmlFor="higher-privilege-account">
                          Which account has higher privileges (e.g. Admin)?
                        </label>
                        <select
                          id="higher-privilege-account"
                          className="field-select"
                          value={higherPrivilegeAccount}
                          onChange={(e) => setHigherPrivilegeAccount(e.target.value as "primary" | "secondary")}
                        >
                          <option value="primary">The first account (Username/Password above)</option>
                          <option value="secondary">The second account</option>
                        </select>
                        <div className="field-hint">
                          The privilege-escalation check tests whether the <em>other</em>, lower-privileged
                          account can reach pages only this one should be able to.
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}

          {(authType === "bearer" || authType === "oauth") && (
            <div className="field-group">
              <label className="field-label" htmlFor="token">
                {authType === "oauth" ? "OAuth Access Token" : "Bearer Token"}
              </label>
              <input
                id="token"
                type="password"
                className="field-input"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                autoComplete="off"
              />
            </div>
          )}

          {authType === "cookie" && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="cookie-name">
                  Cookie Name
                </label>
                <input
                  id="cookie-name"
                  className="field-input"
                  value={cookieName}
                  onChange={(e) => setCookieName(e.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="cookie-value">
                  Cookie Value
                </label>
                <input
                  id="cookie-value"
                  type="password"
                  className="field-input"
                  value={cookieValue}
                  onChange={(e) => setCookieValue(e.target.value)}
                  autoComplete="off"
                />
              </div>
            </>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="api-spec-url">
              API Spec URL <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span>
            </label>
            <input
              id="api-spec-url"
              className="field-input"
              placeholder="https://your-app.example.com/openapi.json"
              value={apiSpecUrl}
              onChange={(e) => setApiSpecUrl(e.target.value)}
            />
            <div className="field-hint">
              If this API has an OpenAPI/Swagger spec, adding it here makes sure every documented
              endpoint is scanned, even ones the crawler wouldn't find on its own.
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="project-path">
              Project Source Folder <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span>
            </label>
            <div style={{ display: "flex", gap: 10 }}>
              <input
                id="project-path"
                className="field-input"
                placeholder="Leave blank to skip dependency scanning"
                value={projectPath}
                onChange={(e) => setProjectPath(e.target.value)}
              />
              <Button variant="secondary" onClick={handleChooseProjectFolder}>
                Browse
              </Button>
            </div>
            <div className="field-hint">
              Point this at the app's source code (the folder with package.json/requirements.txt/pom.xml)
              to also check its dependencies for known vulnerabilities (CVEs), independent of the
              website scan above. Only reads files - nothing here is uploaded or modified.
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Scan Engine</label>
            <div className="profile-grid">
              {ENGINE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`profile-card${engine === option ? " selected" : ""}`}
                  onClick={() => setEngine(option)}
                  disabled={option === "burp"}
                  style={option === "burp" ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
                >
                  <div className="pc-title">{ENGINE_LABELS[option]}</div>
                  <div className="pc-desc">{ENGINE_DESCRIPTIONS[option]}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Scan Profile</label>
            <div className="profile-grid">
              {SCAN_PROFILES.map((profile) => (
                <button
                  key={profile}
                  type="button"
                  className={`profile-card${scanProfile === profile ? " selected" : ""}`}
                  onClick={() => setScanProfile(profile)}
                >
                  <div className="pc-title">{SCAN_PROFILE_LABELS[profile]}</div>
                  <div className="pc-desc">{SCAN_PROFILE_DESCRIPTIONS[profile]}</div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="badge badge-danger" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}

          <div className="button-row">
            <Button variant="primary" size="lg" onClick={handleStartClick} disabled={starting}>
              {starting ? "Starting..." : "Start Scan"}
            </Button>
            <Button variant="secondary" size="lg" disabled title="No scan is currently running">
              Cancel
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate({ name: "history" })}>
              History
            </Button>
            <Button variant="secondary" size="lg" onClick={() => navigate({ name: "settings" })}>
              Settings
            </Button>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>How this works</h3>
          <ol style={{ color: "var(--text-secondary)", paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Confirm you're authorized to test the target</li>
            <li>We authenticate using the details you provide</li>
            <li>The app crawls the site and runs your chosen checks (DAST)</li>
            <li>If you point it at a project folder, its dependencies are also checked for known CVEs (SCA)</li>
            <li>Findings are explained in plain language with a fix for each one</li>
            <li>Everything stays on this computer - nothing is uploaded anywhere except the anonymous dependency name/version lookups sent to OSV.dev</li>
          </ol>
        </div>
      </div>

      {showAuthModal && (
        <AuthorizationModal
          targetUrl={targetUrl}
          isPublicTarget={isLikelyPublicTarget(targetUrl)}
          onConfirm={handleConfirmStart}
          onCancel={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
