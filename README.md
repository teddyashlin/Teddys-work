# SecureProTool

A portable, beginner-friendly QA security testing assistant for Windows.
Enter a URL, pick an authentication method and a scan profile, click **Start
Scan**, and get a plain-language findings dashboard plus HTML/JSON/CSV/PDF
reports - all running locally on your machine.

> **Use only on systems you own or are explicitly authorized to test.**
> Scanning a system without authorization may be illegal. See
> [Authorization Safeguards](#authorization-safeguards) below.

**Just want to use the app?** Follow **[SETUP.md](SETUP.md)** instead of this
file - it's a plain-language walkthrough of how to run your first scan, with
no coding involved. SecureProTool ships with its own built-in **Native
Scanner** and works immediately with no other install required; OWASP ZAP is
an optional second scan engine (see [docs/SCAN_GUIDE.md](docs/SCAN_GUIDE.md))
for broader active-scan coverage and JavaScript-rendered crawling. Everything
below this point is for people building SecureProTool from source.

This is **Phase 1** of a phased build - a real, working end-to-end tool with
an architecture designed so Phases 2-3 (see [Roadmap](#roadmap)) can be added
without rework. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the
full technical design and honest limitations.

## What's in Phase 1

- Home screen: target URL, authentication (None / Basic / Form Login /
  Bearer Token / Session Cookie / OAuth Token), 7 scan profiles (Quick,
  Passive, OWASP Top 10, API Security, Authentication, Regression, Full)
- Mandatory authorization acknowledgment before every scan, plus an optional
  domain allowlist and a warning on public-internet targets
- Live progress bar + activity log while the scan runs
- Findings dashboard: risk score, severity counts, a severity pie chart, and
  a beginner-language explanation + fix for every finding
- Scan history, stored locally in SQLite
- Reports in HTML, JSON, CSV, and PDF - generated 100% locally
- Credentials encrypted via Windows DPAPI (Electron `safeStorage`), never
  written to disk in plain text, never included in any report or log
- **Three selectable scan engines** - a built-in **Native Scanner** (no
  external install, no dependency, on by default: its own crawler, 12 passive
  header/CSP/cookie/disclosure rules, and the fuzzer below), **OWASP ZAP**
  (free, full REST API, tuned to maximum active-scan thoroughness - broader
  active-scan rule library and real JavaScript-rendered crawling via its AJAX
  Spider), and **Burp Suite** - Community Edition **cannot** run automated
  scans (Scanner + automation API are Pro/Enterprise-only, paid features), so
  the Burp adapter is a documented stub ready for a Pro/Enterprise license
  later. See [docs/SCAN_GUIDE.md](docs/SCAN_GUIDE.md) for a full breakdown of
  what each engine and scan profile does.
- **Form Login actually logs in** and crawls/tests the whole authenticated
  site, not just the login page - real ZAP Authentication Context wiring
  with auto-detected login fields (ZAP engine), or automatic login-form
  detection with re-authentication if the session drops mid-crawl (Native
  engine)
- **Automated fuzzer** (the free equivalent of Burp's Intruder) - fuzzes
  discovered parameters for SQL injection, XSS, OS command injection, and
  path traversal, with automated re-verification of time-based hits before
  they're reported
- **Session security tests** - session fixation, reuse-after-logout, and
  JWT token-tampering checks for Authentication/Full scan profiles
- **Full-site coverage** - AJAX Spider (real headless-browser crawling for
  JavaScript-rendered sites), sitemap.xml ingestion, OpenAPI/Swagger import,
  and a "Pages Crawled" count on every scan so coverage is visible, not
  assumed
- **POST-body parameter fuzzing** - the automated fuzzer now covers form
  fields submitted via POST, not just GET query parameters
- **Cross-account access testing (IDOR + privilege escalation)** - optional,
  off by default; logs in as two accounts (you pick which one has higher
  privileges) and checks both whether one account can see another's data
  (IDOR) and whether the lower-privileged account can reach admin-only pages
  - directly, via a tampered role/permission cookie, or via a tampered JWT
  claim. All labeled "Needs Manual Verification" since these checks are
  inherently heuristic
- **Severity filter on the Findings dashboard** - toggle Critical/High/
  Medium/Low/Informational chips to focus on just the severities you care
  about; findings are also now correctly ordered by actual risk everywhere
- **Dependency vulnerability scanning (SCA)** - optional "Project Source
  Folder" field, independent of and in addition to the website scan. Checks
  `package.json`/`package-lock.json`, `requirements.txt`, and `pom.xml`
  dependencies against the OSV.dev vulnerability database, with a real CVSS
  v3.1 score computed for entries that don't carry a precomputed severity.
  Detection and reporting only - it never edits your dependency files, never
  touches git, and never opens a PR
  (a real ordering bug put Informational findings ahead of Low/Medium in the
  dashboard table - fixed)
- **Optional Nuclei integration** - point Settings at a Nuclei install for a
  second-opinion scan using its community template library; skipped
  entirely if left unconfigured

## Prerequisites

1. **Node.js 20+** (for building from source) - https://nodejs.org

That's it - the built-in **Native Scanner** engine has no other
dependencies and works immediately. The following two are only needed if
you also want the **OWASP ZAP** engine available (broader active-scan rule
coverage, real JavaScript-rendered crawling):

2. **Java 11+** - required by OWASP ZAP (step 3). [Adoptium](https://adoptium.net)
   is a good free source if you don't already have it.
3. **OWASP ZAP** (free) - https://www.zaproxy.org/download/ - the ZAP scan
   engine. SecureProTool does not bundle it (that would bloat the portable
   exe and duplicate ZAP's own licensing/updates); instead it either launches
   your local ZAP install in daemon mode, or attaches to a ZAP instance
   you've already started. **Close the ZAP desktop app itself** before
   running SecureProTool if it opens automatically after install - the two
   can't share the same ZAP profile folder at the same time.

These same steps, written for a non-developer, are in [SETUP.md](SETUP.md).
For what each engine and scan profile actually does, see
[docs/SCAN_GUIDE.md](docs/SCAN_GUIDE.md).

## Setup (from source)

```bash
npm install
npm run dev
```

This launches the Electron app with hot-reloading. The Home screen's Scan
Engine selector defaults to **Native** - no further setup needed. To also
use the ZAP engine, go to **Settings** and point **ZAP Launcher Path** at
your `zap.bat` (typically `C:\Program Files\ZAP\Zed Attack Proxy\zap.bat`),
then click **Test Connection**.

## Building the portable executable

```bash
npm run package:portable
```

or, from PowerShell:

```powershell
.\scripts\build-portable.ps1
```

Output: `apps/desktop/release/SecureProTool.exe` - a single portable file,
no installer, run it directly from a folder or USB drive. Scan history and
settings are still saved per-Windows-user (in `%APPDATA%`), so the exe itself
stays stateless and copyable between machines.

## Running tests

```bash
npm run test
```

## Authorization Safeguards

- Every scan requires an explicit, typed-through checkbox confirmation
  ("I confirm that I own this system, or I have explicit written
  authorization...") before it starts - re-validated in the backend, not
  just the UI.
- Settings supports an optional **domain allowlist**; when
  "Only allow scanning targets on the allowlist" is enabled, any other
  target is rejected before a scan starts.
- Public (non-local/private) targets trigger a visible warning in the
  authorization dialog and the activity log.
- No credential, target data, or finding is ever sent to a third party.
  There is no analytics, telemetry, or cloud storage anywhere in this
  codebase.

## Project Structure

```
SecureProTool/
  apps/desktop/         Electron app (main, preload, renderer)
  packages/shared-types/  Types shared between main and renderer
  docs/                  Architecture, IPC API, database schema
  samples/               Example generated report + seed data
  scripts/               Build helpers
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/API.md`](docs/API.md),
[`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md), and
[`docs/SCAN_GUIDE.md`](docs/SCAN_GUIDE.md) (what each scan engine/profile
does) for details.

## Roadmap

Explicitly out of scope so far, but designed for:

- Live LLM-backed AI assistant (opt-in, no data leaves the machine unless
  you explicitly configure and trigger it) alongside the current offline
  knowledge-base explanations
- Custom-named anti-CSRF token support for Form Login (common names like
  ASP.NET's `__RequestVerificationToken` are handled; app-specific names
  aren't recognized)
- JS-rendered (SPA) *login form* detection - the AJAX Spider now handles
  JS-rendered content in general, but a login page built entirely
  client-side still won't be auto-detected
- Real Burp Suite Professional/Enterprise integration once a license/API key
  is available
- Trend graphs, previous-scan comparison, and new/resolved/false-positive
  triage
- Azure DevOps and Jira integration (auto-create defects from findings)
- Scheduled scans and CI/CD pipeline integration
- Playwright/Selenium regression test generation from findings
- Email/Slack notifications
- Plugin architecture

## License & Disclaimer

This tool is provided for authorized security testing and QA use only. The
authors are not responsible for misuse. Always obtain written authorization
before testing any system you do not own.
