# SecureProTool — Scan & Engine Guide (Knowledge Transfer)

This is the deep-dive reference for **what each scan engine and scan profile
actually does**, why it exists, and when to reach for it. [SETUP.md](../SETUP.md)
gets you running your first scan; this document is for understanding what's
happening once you are.

---

## 1. Quick decision checklist

| Situation | Use this engine | Use this profile |
|---|---|---|
| First-ever scan, just want to confirm it works | Native | Quick |
| No Java/ZAP install allowed on this machine (locked-down corporate PC) | Native | any |
| Maximum depth, ZAP is already installed | OWASP ZAP | Full |
| Site requires login | Native or ZAP + **Form Login** (not Basic - see [§4](#4-authentication-types)) | Authentication or Full |
| Want to check for IDOR / privilege escalation | Form Login + secondary account fields | Authentication or Full |
| Read-only compliance check, zero risk of side effects | Either engine | Passive |
| Want broader CVE/template coverage on top of everything else | Either engine + configure Nuclei in Settings | any |
| Also want to check the app's dependencies for known CVEs | Either engine + set **Project Source Folder** | any |
| Site is a JavaScript-heavy SPA | OWASP ZAP (AJAX Spider) | Full |
| Burp Suite | Not usable yet - Community Edition can't run automated scans. See [§3.3](#33-burp-suite-not-available-yet) | — |

---

## 2. Scan engines

SecureProTool separates **what to test** (scan profile) from **who does the
testing** (scan engine). Pick the engine on the Home screen's "Scan Engine"
selector.

### 2.1 Native Scanner (default)

SecureProTool's own built-in engine. No external process, no install, no
Java - it's just code running inside the app.

**How it works:**
1. **Crawl** ([`nativeCrawler.ts`](../apps/desktop/src/main/engines/nativeCrawler.ts)) - a same-origin, link/form-following crawler starting from the target's origin. Regex-based HTML parsing (no headless browser), so it only finds server-rendered links/forms.
2. **Passive rules** ([`passiveScanRules.ts`](../apps/desktop/src/main/engines/passiveScanRules.ts)) - analyzes every page the crawler already fetched. Zero extra traffic to the target. See [§5](#5-what-each-check-actually-tests) for the full rule list.
3. **Active fuzzer** ([`fuzzer/httpFuzzer.ts`](../apps/desktop/src/main/engines/fuzzer/httpFuzzer.ts)) - sends crafted payloads to every discovered GET query parameter and POST form field.
4. **Session security / IDOR / privilege escalation testers** - same checks ZAP uses, just called directly (they never depended on ZAP in the first place).
5. **Nuclei** (optional) - if configured in Settings, runs as a second opinion.

**Pros:** zero external dependencies, fastest to start, works on machines where installing Java/ZAP isn't possible or allowed.

**Cons / honest limitations:**
- No JavaScript execution - a single-page app whose content only appears after client-side rendering won't be discovered. ZAP's AJAX Spider (real headless browser) covers this; the native crawler doesn't yet.
- Narrower active-scan rule coverage than ZAP's ~100+ built-in active rules - the native fuzzer covers SQL injection (error + time-based), XSS, command injection, and path traversal specifically, rather than ZAP's much broader rule library. Nuclei (if configured) helps close this gap with community CVE/misconfig templates.
- If a form login's session drops mid-crawl, it auto-recovers (re-detects the login form and re-authenticates, capped at 2 attempts) - but if the **auth type itself is wrong for the target** (e.g. Basic Auth against a site that actually uses cookie-based Form Login), no amount of retrying fixes that. See [§4](#4-authentication-types).

### 2.2 OWASP ZAP

Drives a real, separately-installed copy of [OWASP ZAP](https://www.zaproxy.org/)
via its REST API - either launching it in daemon mode or attaching to one
you've already started. See [SETUP.md](../SETUP.md) for installation.

**How it works:**
1. **Crawl** - ZAP's traditional Spider (link-following) plus, for deeper profiles, the **AJAX Spider** (drives a real headless browser, so it can execute JavaScript and discover client-rendered routes the traditional spider can't see at all).
2. **Passive scan** - ZAP's own built-in passive rule library (much larger than the native engine's 12 rules) runs automatically on every request/response ZAP observes.
3. **Active scan** - ZAP's ~100+ built-in attack rule modules, tuned by **Scan Thoroughness** in Settings (Standard = ZAP's default Medium/Medium; Maximum = High strength / Low threshold, finds more but is much slower and heavier).
4. **Forced User Mode** - for Form Login, ZAP re-authenticates automatically the instant it detects a "logged out" page, for the entire duration of the scan. This is more robust than the native engine's capped 2-attempt recovery.
5. Same fuzzer / session-security / IDOR / privilege-escalation / Nuclei checks run afterward, identical to the native engine.

**Pros:** much broader active-scan rule coverage, real JavaScript-rendered crawling, more resilient session handling for long scans.

**Cons:** requires a separate Java install and a running ZAP process (extra moving part, extra failure modes - AV/EDR software locking newly-extracted files, disk space exhaustion mid-scan, JVM startup time of 20-75 seconds especially on first launch).

### 2.3 Burp Suite (not available yet)

The `BurpEngine` exists as a documented stub - every method throws or reports
unavailable. Burp Community Edition's Scanner and automation API are
Pro/Enterprise-only paid features, so there's nothing free to wire up yet.
Selecting it in the UI is disabled. Will become real once a Pro/Enterprise
license is available.

---

## 3. Scan profiles

A profile controls **what runs**, independent of which engine executes it.
Both engines respect the same profile semantics.

| Profile | Crawl | Passive checks | Active scan (fuzzer/ZAP active/Nuclei) | Session security / IDOR / priv-esc | Typical use |
|---|---|---|---|---|---|
| **Quick** | Yes | Yes | No | No | Fast sanity check - "does this even work, are the obvious headers missing" |
| **Passive** | No (single request only) | Yes | No | No | Zero-risk, read-only compliance pass - never sends attack traffic |
| **OWASP Top 10** | Yes | Yes | Yes | No | Baseline coverage of the industry-standard OWASP Top 10 categories |
| **API Security** | Yes (+ OpenAPI import if provided) | Yes | Yes | No | APIs/backends - pair with **API Spec URL** to also test documented-but-unlinked endpoints |
| **Authentication** | Yes | Yes | Yes | Yes | Logged-in apps - session fixation, logout reuse, JWT tampering, and (with a second account) IDOR/privilege escalation |
| **Regression** | Yes | Yes | Yes | No | Re-testing after a fix/deploy - same mechanics as OWASP Top 10, framed as a repeat pass |
| **Full** | Yes | Yes | Yes | Yes | Deepest available automated pass - everything else runs |

**Notes:**
- "Active scan" here means: the native fuzzer, ZAP's active scanner, and Nuclei (if configured) - whichever apply to the engine you picked.
- Session security / IDOR / privilege-escalation checks only run for **Authentication** and **Full**, and only actually produce IDOR/priv-esc findings if you also filled in a second username/password on the Home screen.
- No profile is a substitute for manual testing of business logic - see the "Limitations" section every generated report includes.

---

## 4. Authentication types

| Type | What it does | Needs | Common mistake |
|---|---|---|---|
| **None** | No auth headers sent at all | - | - |
| **Basic** | Sends `Authorization: Basic <base64(user:pass)>` on every request | Username, password | Using this against a site that actually uses cookie-based Form Login - the header is simply ignored, and the crawl silently dead-ends on an unauthenticated redirect. **If ASP.NET-style cookies (`ASP.NET_SessionId`, `__RequestVerificationToken`) or a `/Login/...` redirect show up in results, the site almost certainly needs Form Login instead.** |
| **Form Login** | Auto-detects the login `<form>`, submits it, verifies the resulting session actually works (re-checks the target URL), and - for the native engine - re-authenticates automatically if the session drops mid-crawl | Login page URL, username, password | Sites needing 2FA/CAPTCHA/SSO or a JS-computed hidden field aren't handled by the automatic detector - the progress log will say so explicitly rather than pretending it worked |
| **Bearer Token** | Sends `Authorization: Bearer <token>` | A token you already have | Token expiring mid-scan - there's no refresh mechanism |
| **Session Cookie** | Sends a literal `Cookie: name=value` you provide | Cookie name + value from an already-logged-in browser session | Same expiry caveat as Bearer |
| **OAuth Token** | Same mechanism as Bearer (sends the token as a Bearer header) | A token you already have | Same as Bearer |

**Cross-account testing (IDOR / privilege escalation):** only available with
Form Login. Fill in a second username/password and mark which one has higher
privileges - this runs two extra checks: whether the lower-privileged account
can load the higher-privileged account's pages (IDOR), and whether it can
reach admin-only pages directly, or by copying a role/permission-looking
cookie from the higher account's session. Both are always labeled **"Needs
Manual Verification"** - they're a strong lead based on heuristics (similar
response size/shape), not a certainty.

---

## 5. What each check actually tests

### 5.1 Passive scan rules (native engine's 12 built-in checks)

Every rule below runs against already-fetched responses - no extra traffic
to the target.

| Alert | What it catches |
|---|---|
| CSP Header Not Set | No `Content-Security-Policy` header at all |
| CSP: Failure to Define Directive with No Fallback | `default-src` missing, and other fetch directives (script-src, style-src, etc.) aren't explicitly set either |
| CSP: Wildcard Directive | Any CSP directive allows `*` (any source) |
| CSP: script-src unsafe-eval / unsafe-inline | CSP weakened to allow `eval()` or inline `<script>` |
| CSP: style-src unsafe-inline | CSP weakened to allow inline `<style>`/style attributes |
| Strict-Transport-Security Header Not Set | HTTPS response missing HSTS |
| X-Content-Type-Options Header Missing | Missing `nosniff`, allowing MIME-sniffing |
| Missing Anti-clickjacking Header | No `X-Frame-Options` and no CSP `frame-ancestors` |
| Cookie Without Secure Flag / No HttpOnly Flag / without SameSite Attribute | Cookie flag hygiene issues |
| Cross-Domain Misconfiguration | `Access-Control-Allow-Origin: *` combined with `Access-Control-Allow-Credentials: true` |
| Sub Resource Integrity Attribute Missing | Cross-origin `<script>`/`<link>` without an `integrity` attribute |
| Server / X-Powered-By / X-AspNet-Version disclosure | Response headers leaking specific software versions |
| Information Disclosure - Suspicious Comments | HTML comments containing keywords like `TODO`, `password`, `secret` |
| Information Disclosure - Debug Error Messages | Stack traces / unhandled-exception text in the response body |
| Application Error Disclosure | HTTP 5xx responses |
| Re-examine Cache-control Directives | Account/admin/profile-looking URLs without `Cache-Control: no-store` |

(OWASP ZAP's own passive scanner covers a much larger superset of this same
category of checks - CSP/header/cookie analysis, information disclosure,
etc. - the table above is specifically the native engine's rule set.)

### 5.2 Active fuzzer (both engines)

Discovers every GET query parameter and POST form field the crawler found,
then sends a curated set of payloads per parameter (capped at 60 parameters
per scan, with a delay between requests):

- **SQL injection** - error-based (checks the response for DB error signatures like `You have an error in your SQL syntax`) and time-based blind (injects a `SLEEP(5)`-style delay, then re-sends the original value to confirm the delay disappears before reporting it - guards against false positives from ordinary network jitter).
- **Cross-Site Scripting (XSS)** - reflects a unique per-scan marker in `<script>`/`onerror`/`onload` contexts, checking it appears unescaped (not just present as safe encoded text).
- **OS Command Injection** - payloads using `;`, `|`, `` ` ``, and `$()`; flags a hit only if the marker appears *without* the full literal payload text, meaning the shell metacharacters were actually interpreted rather than just echoed back.
- **Path Traversal** - `/etc/passwd` and Windows `win.ini` style payloads, confirmed via file-content signatures (`root:...:0:0:`, `[fonts]`) in the response.

### 5.3 Session security tests (Authentication / Full profiles, Form Login only)

- **Session fixation** - checks the session cookie actually changes after login (a login that keeps the pre-login cookie value is fixation-vulnerable).
- **Reuse after logout** - finds a detected logout link, follows it, then checks whether the *old* cookie still grants access.
- **JWT tampering** - if a JWT is found, tries `alg: none` bypass, tampering the identity claim, and tampering a privilege claim.

### 5.4 IDOR & privilege escalation testers (with a second account configured)

- **IDOR** - fetches every discovered URL containing an ID-looking parameter (`id`, `user_id`, `account_id`, etc.) as both accounts and flags URLs where both get a similarly-sized successful response.
- **Privilege escalation** - checks whether the lower-privileged account can load admin-path-looking URLs directly, and separately tries swapping a role/permission-looking cookie from the higher account onto the lower account's session.

### 5.5 Dependency scanner / SCA (optional, independent of the website scan)

Point **Project Source Folder** (Home screen) at the app's source code.
Reads `package.json`/`package-lock.json`, `requirements.txt`, or `pom.xml`
and checks every dependency version against [OSV.dev](https://osv.dev) (a
free public vulnerability database), computing a CVSS v3.1 score for entries
that don't already carry one. This is the **one feature that sends any data
outside your machine** - just a package name and version, never your code or
site data. Detection only - never modifies your project or touches git.

### 5.6 Nuclei (optional, Settings)

If you separately install [Nuclei](https://github.com/projectdiscovery/nuclei)
and set its path in Settings, both engines run it as a second opinion using
its community template library (thousands of CVE/misconfiguration templates)
- this is what gives either engine broader signature-based coverage without
SecureProTool having to hand-write every rule itself. Leave the path blank to
skip it entirely.

---

## 6. Reading the results

- **Severity**: Critical / High / Medium / Low / Informational - drives the Risk Score and the dashboard's severity chips.
- **Confidence**: High / Medium / Low - how sure the check is about the finding, independent of severity.
- **"Needs Manual Verification"** badge: only on IDOR/privilege-escalation findings - these are heuristic leads, not confirmed bugs.
- **Alert detail fields** (click/expand a finding, in-app or in the HTML report) - mirrors OWASP ZAP's own alert detail view:
  - **Parameter** - the specific header/field the finding is about.
  - **Attack** - the exact value that triggered it (a header's raw content, or the payload sent).
  - **WASC ID** - Web Application Security Consortium threat classification.
  - **Source** - which check produced it (e.g. `Passive (Native)`, `Active (Fuzzer)`, `Passive (ZAP, 10055-4)`).
  - **Alert Reference** - a stable per-rule ID.
  - **Input Vector** - where the tested value came from (Response Header, Query Parameter, Form Field, etc.)
- **Report formats**: HTML (human-readable, same detail as the in-app view), JSON (raw scan record), CSV (findings table), PDF (rendered from the HTML report). All generated 100% locally.

---

## 7. Troubleshooting quick-reference

| Symptom | Likely cause |
|---|---|
| Scan finishes in a few seconds with almost no findings, "Pages Crawled: 1" | Authentication didn't actually work - check the "Authenticating" line in the progress log for a warning message rather than assuming a fast scan means a clean site. Most common cause: wrong auth type for this specific site (see [§4](#4-authentication-types)). |
| "OWASP ZAP was not found and is not already running" | ZAP Launcher Path in Settings is empty/wrong, or ZAP isn't installed - or just switch the Home screen's Scan Engine to **Native**, which needs no external install at all. |
| "Authenticated crawling is not available" / login verification warning | The username/password were wrong, or the site's login needs something the automatic detector can't replicate (2FA, CAPTCHA, SSO, a JS-computed field). The scan still runs against whatever's reachable unauthenticated rather than stopping outright. |
| Findings all point at the same one URL like `/Login/RedirectUnauthorized` or similar | Same root cause as the first row - the crawl never got past an unauthenticated redirect. |
| Very few/no findings even though auth looks fine | Quick/Passive profiles are intentionally light - try OWASP Top 10 or Full for real depth. |
