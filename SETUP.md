# SecureProTool — Setup Guide

This guide is for people **using** SecureProTool, not developers building it.
No coding knowledge needed. Follow the steps in order - each one is quick.

## What you need before you start

SecureProTool itself is portable (no installer) and ships with its own
built-in scan engine - the **Native Scanner** - so it can scan a target with
**nothing else installed**. Just copy `SecureProTool.exe` and go (skip
straight to [Step 3](#step-3-run-securepro-tool)).

If you want the **OWASP ZAP** engine as well (a second, optional scan engine
with broader active-scan coverage and real JavaScript-rendered crawling -
see [docs/SCAN_GUIDE.md](docs/SCAN_GUIDE.md) for the difference), you'll also
need Java and ZAP itself, covered in Steps 1-2 below. Skip them entirely if
the built-in Native Scanner is all you need.

| # | What | Why | Required? |
|---|------|-----|-----------|
| 1 | **Java** (version 11 or newer) | ZAP is a Java application and won't run without it | Only if you want the ZAP engine |
| 2 | **OWASP ZAP** (free) | An optional second scan engine | Only if you want the ZAP engine |
| 3 | **SecureProTool.exe** | The app itself | Always |

### Step 1: Install Java (optional - only if you want the ZAP engine)

1. Go to [https://adoptium.net](https://adoptium.net) (a trusted, free, official source for Java).
2. Download the latest **LTS** version for Windows (x64 installer, `.msi`).
3. Run the installer with default options.

If you're not sure whether you already have Java, just try Step 2 first - the
ZAP installer will tell you if Java is missing.

### Step 2: Install OWASP ZAP (optional - only if you want the ZAP engine)

1. Go to [https://www.zaproxy.org/download/](https://www.zaproxy.org/download/).
2. Download the **Windows installer** (not the "cross-platform" jar unless
   you know what that means).
3. Run the installer with default options. Default install location is
   `C:\Program Files\ZAP\Zed Attack Proxy`.
4. **Close the ZAP application window if it opens automatically after
   installing.** SecureProTool needs to launch and manage ZAP itself in the
   background - having the ZAP desktop app open at the same time causes a
   conflict ("home directory already in use") because they'd both be trying
   to use the same ZAP profile folder.

### Step 3: Run SecureProTool

1. Copy `SecureProTool.exe` anywhere you like (Desktop, USB drive, a project
   folder) - no installation needed, just double-click it.
2. The app window opens. The Home screen's **Scan Engine** selector already
   defaults to **Native** - you can go straight to
   [Running your first scan](#running-your-first-scan) now if that's all you
   need.

### Step 4 (optional): Point SecureProTool at ZAP

1. Click **Settings** in the top-right.
2. Under **Scan Engine (OWASP ZAP)**, set:
   - **ZAP Launcher Path**: click Browse and select `zap.bat`, found inside
     wherever you installed ZAP (default:
     `C:\Program Files\ZAP\Zed Attack Proxy\zap.bat`)
   - **Host**: leave as `127.0.0.1`
   - **Port**: leave as `8080`
   - **API Key**: type any word or phrase you want, e.g. `mysecurekey123`.
     This isn't a password you need to remember or look up anywhere - it's
     just a shared secret SecureProTool creates and uses automatically to
     talk to the copy of ZAP it launches for you.
3. Click **Test Connection**.
   - The **very first time**, this can take up to a couple of minutes - ZAP
     sets up its own private working folder for SecureProTool and downloads
     its latest components in the background. If it seems to fail on the
     very first try, wait a bit and click **Test Connection** again.
   - After that first time, it's back to fast (20-30 seconds) on every
     future launch.
   - You'll see a success message once it connects.
4. Click **Save Settings**.

## Running your first scan

For a full explanation of every scan engine and scan profile, see
[docs/SCAN_GUIDE.md](docs/SCAN_GUIDE.md) - the steps below just get you
running.

1. Go to **Home**.
2. **Target URL**: enter a website you own or are explicitly authorized to
   test. Don't scan a site without permission - see the warning the app
   shows you before every scan.
3. **Authentication Type**: leave as **No Authentication** for your very
   first scan, even if the site has a login - this proves everything is
   wired up correctly before you try anything more advanced.
4. **Scan Profile**: choose **Quick Scan** for a fast first run.
5. Click **Start Scan**, confirm you're authorized in the popup, and watch
   the progress screen.
6. When it finishes, click **View Findings** to see the results, and
   **Generate Report** to save a copy (HTML, PDF, JSON, or CSV).

Once that works, you can try:
- **Authentication Type: Form Login** to scan a site you have to log into -
  fill in the login page URL, your username, and password. SecureProTool
  detects the login form automatically and verifies the login actually
  worked before scanning further.
- **Scan Profile: Full Scan** or **Authentication Scan** for much deeper
  testing (active vulnerability scanning, automated fuzzing, and - for
  logged-in scans - session security checks). These take longer.
- **API Spec URL** (optional, any scan) - if the site has an
  OpenAPI/Swagger spec, paste its URL in and every documented endpoint gets
  scanned, even ones the crawler wouldn't find on its own.
- **"Also test cross-account access control (IDOR & privilege escalation)"**
  (optional, Form Login only) - check this box and provide a second
  username/password to run two related checks: whether one logged-in
  account can see another account's data (IDOR), and - if you tell it which
  account has higher privileges (e.g. Admin vs. standard User) - whether the
  lower-privileged account can reach admin-only pages, either directly or by
  copying a role/permission-looking cookie from the higher-privileged
  account's session. Findings from these checks are always labeled "Needs
  Manual Verification" - they're a strong lead, not a certainty, so treat
  them as something to check by hand rather than a confirmed bug.
- **Findings dashboard severity filter** - on the Findings screen, click the
  Critical/High/Medium/Low/Informational chips above the results table to
  show only the severities you're currently focused on.
- **Nuclei** (optional, Settings screen) - if you separately install
  [Nuclei](https://github.com/projectdiscovery/nuclei) and point Settings at
  its executable, scans will also run it as a second opinion using its
  community template library. Leave this blank to skip it entirely.
- **Project Source Folder** (optional, any scan) - point this at the app's
  source code (the folder containing `package.json`, `requirements.txt`, or
  `pom.xml`) to also check its dependencies for known vulnerabilities (CVEs)
  - a completely different kind of check from everything else in this app:
  instead of testing the running website, it checks whether any library the
  project depends on has a publicly known security issue. This is the one
  feature where a small amount of data (just a dependency's name and
  version - never your code or site data) is sent to a third party
  (OSV.dev, a free public vulnerability database) to look it up. It only
  reads files from the folder you point it at - it never modifies your
  project, and it doesn't need or use git in any way.

After a scan, check the **Pages Crawled** number on the Findings dashboard -
it's a direct measure of how much of the site the scan actually reached. If
it looks low for how big the site actually is, try adding an API Spec URL or
a sitemap.xml (SecureProTool picks one up automatically at
`<yoursite>/sitemap.xml` if it exists) to help it find more.

## Troubleshooting

**"OWASP ZAP was not found and is not already running"**
The ZAP Launcher Path in Settings is empty, wrong, or ZAP isn't installed.
Either re-check Step 4 above, or just switch the Home screen's **Scan
Engine** to **Native** - it needs no external install at all.

**Test Connection fails repeatedly**
Make sure the ZAP desktop application isn't already open (Step 2, point 4).
Check Windows Task Manager for a `java.exe` or `javaw.exe` process and close
it, then try again.

**A Form Login scan says "Authenticated crawling is not available" (ZAP) or "Could not log in" / "still shows a login page" (Native)**
SecureProTool tried to log in on its own and couldn't confirm it worked. This
usually means:
- The username/password were typed incorrectly, or
- The login page uses a security mechanism (an uncommon anti-forgery token
  name, multi-factor authentication, a CAPTCHA, SSO) this version doesn't
  recognize, or
- **Authentication Type is set wrong for this site** - Basic Authentication
  sent to a site that actually uses cookie-based Form Login does nothing at
  all; if you see ASP.NET-style cookies or an unauthorized-redirect URL in
  the results, switch to **Form Login** with the real login page URL.
The scan still runs against the public (non-logged-in) parts of the site
rather than stopping outright - check the activity log for the specific
reason.

**The scan finished in a few seconds with very few or no findings, "Pages Crawled: 1"**
Authentication almost certainly didn't work - see the row above. A scan that
finishes in seconds with a single page found is not a clean site, it's a
scan that never got past a login/unauthorized redirect. Check the
"Authenticating" line in the activity log for a warning message.

**The scan finished with very few or no findings but authentication clearly worked**
- **Quick Scan** and **Passive Scan** are intentionally fast/light and don't
  actively test for vulnerabilities - try **OWASP Top 10** or **Full Scan**
  for real depth.
- Make sure the target actually has content to find - a single static page
  won't have much to report on.

**I don't know what any of this means / I got a scary-looking error**
Check the activity log on the progress screen - errors are written in plain
English, not technical jargon, and explain what to try next.

## What SecureProTool does and doesn't do

- Everything runs on your computer. No target data, credentials, or findings
  are ever sent anywhere outside your machine.
- SecureProTool will not scan a target unless you explicitly confirm you're
  authorized to test it, every single time.
- This tool is for testing systems you own or have written permission to
  assess. Do not use it against anything else.
