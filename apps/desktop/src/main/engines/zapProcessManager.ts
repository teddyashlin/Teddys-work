import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  chmodSync,
  openSync,
  closeSync,
  fstatSync,
  readSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import type { ZapClient } from "./zapClient";

const managedProcesses = new Map<number, ChildProcess>();

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

// Below this, ZAP's daemon reliably fails to finish starting (it needs
// headroom for its own add-ons/rule packs on top of the JVM baseline).
const MIN_ZAP_HEAP_MB = 256;

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.trim().toLowerCase());
}

/**
 * A dedicated ZAP profile keeps this app's scan state isolated from any
 * manual ZAP Desktop usage on the same machine - sharing the default
 * ~/ZAP home directory caused a real conflict earlier ("home directory
 * already in use") when both tried to use it at once. ZAP's installer
 * bundles a full default add-on set in its own install folder
 * (confirmed: <install>/plugin/*.zap), so a fresh home directory still has
 * everything needed to spider/scan immediately - it isn't starting from
 * nothing, it just tracks its own copy of add-on state going forward.
 */
export function getZapHomeDir(): string {
  const dir = join(app.getPath("userData"), "zap-home");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function getZapLogPath(): string {
  return join(getZapHomeDir(), "zap.log");
}

const LOG_TAIL_BYTES = 8192;

/**
 * ZAP's disk-space watchdog force-shuts-down the daemon when free space
 * runs critically low mid-scan (logged as "Out of disk space" / "not enough
 * space on the disk" in zap.log), which then surfaces to our poll loop as a
 * bare connection failure that gives no hint why. Reading the log's tail
 * after such a failure lets callers report the real cause instead of a
 * generic "ZAP crashed or was closed" message.
 */
export function wasZapKilledByDiskSpace(): boolean {
  const logPath = getZapLogPath();
  if (!existsSync(logPath)) return false;
  const fd = openSync(logPath, "r");
  try {
    const size = fstatSync(fd).size;
    const readSize = Math.min(size, LOG_TAIL_BYTES);
    const buffer = Buffer.alloc(readSize);
    readSync(fd, buffer, 0, readSize, size - readSize);
    return /out of disk space|not enough space on the disk/i.test(buffer.toString("utf-8"));
  } finally {
    closeSync(fd);
  }
}

/**
 * ZAP's API key is a real credential (it grants full control of the ZAP
 * instance). Passing it via `-config api.key=...` puts it directly on the
 * process command line, which any other process/user on the same machine
 * can read (Task Manager's "Command line" column, `wmic process get
 * commandline`, Process Explorer, /proc/<pid>/cmdline on Linux). Writing it
 * to a properties file instead (loaded via `-configfile`) and restricting
 * that file to the current user closes that exposure. The file lives in the
 * app's own userData folder (not a shared/world-readable temp directory) and
 * is overwritten on every launch, so no stale copy of an old key lingers.
 */
function writeZapConfigFile(apiKey: string): string {
  const path = join(getZapHomeDir(), "launch.properties");
  const contents = [
    `api.key=${apiKey}`,
    "api.addrs.addr.name=.*",
    "api.addrs.addr.regex=true",
    // ZAP's default checks its marketplace for newer add-ons on every daemon
    // start and, if any are found, auto-downloads and installs them before
    // finishing startup - observed taking minutes (well past waitForZap's
    // timeout below) whenever this install has several updates pending.
    // Automation should always run reproducibly with whatever add-ons are
    // already installed instead.
    "start.checkForUpdates=false",
    "start.checkAddonUpdates=false",
    "start.installAddonUpdates=false",
    "start.installScannerRules=false",
    "",
  ].join("\n");
  writeFileSync(path, contents, { encoding: "utf-8", mode: 0o600 });
  try {
    // Best-effort on Windows (NTFS ACLs, not POSIX mode bits, actually gate
    // access there) - still correct and meaningful on macOS/Linux ZAP
    // installs, and harmless where it's a no-op.
    chmodSync(path, 0o600);
  } catch {
    // Non-fatal - the file still only contains a key ZAP itself generated
    // for this one local session, not a target-site credential.
  }
  return path;
}

/**
 * ZAP is a separate Java application - this tool does not bundle it (that
 * would make the portable exe enormous and duplicate ZAP's own licensing).
 * Instead we either attach to an already-running ZAP daemon, or launch the
 * user-configured zap.bat in daemon mode ourselves.
 */
export async function ensureZapRunning(options: {
  zapPath: string;
  host: string;
  port: number;
  apiKey: string;
  client: ZapClient;
  /** Caps the JVM heap via -Xmx when we're the ones launching ZAP. 0 or omitted means no cap. */
  maxHeapMb?: number;
}): Promise<{ started: boolean }> {
  const alreadyRunning = await pingZap(options.client);
  if (alreadyRunning) return { started: false };

  if (!options.zapPath || !existsSync(options.zapPath)) {
    throw new Error(
      "OWASP ZAP was not found and is not already running. Set the ZAP path in Settings, " +
        "or start ZAP yourself in daemon mode before starting a scan.",
    );
  }

  // Only applies when we're the ones launching ZAP - an already-running
  // instance (handled by the pingZap() check above) is the user's own setup
  // and outside our control either way. The risk is specifically that we
  // configure ZAP's API with address-restriction disabled
  // (api.addrs.addr.name=.* below) for automation, which would expose full
  // control of ZAP to the network if bound to anything but loopback.
  if (!isLoopbackHost(options.host)) {
    throw new Error(
      `Refusing to launch OWASP ZAP bound to "${options.host}" - only 127.0.0.1/localhost is ` +
        "supported when SecureProTool starts ZAP itself, since its API access restriction is " +
        "disabled for automation. To use a ZAP instance on another host, start it yourself and " +
        "point Settings at it - it will be used as-is without this restriction.",
    );
  }

  const zapArgs = [
    "-daemon",
    "-host",
    options.host,
    "-port",
    String(options.port),
    "-dir",
    getZapHomeDir(),
    "-configfile",
    writeZapConfigFile(options.apiKey),
  ];

  // ZAP's own zap.bat/zap.sh launcher recognizes any -X-prefixed argument
  // (the JVM's own option syntax, e.g. -Xmx512m) and forwards it straight
  // through to the underlying `java` invocation - this is the documented
  // way to cap ZAP's heap without hand-editing the script. Omitted (or 0)
  // leaves Java's own default in place, which on a machine with a lot of
  // RAM can be several GB.
  if (options.maxHeapMb && options.maxHeapMb > 0) {
    // A cap below this floor isn't "a smaller ZAP", it's a ZAP that can
    // never finish starting - a misconfigured value here (e.g. a stray
    // digit) previously produced -Xmx10m and every scan silently timed out
    // waiting for a daemon that never came up. Clamp instead of trusting
    // the raw setting at the one point it actually turns into a JVM arg.
    const safeHeapMb = Math.max(options.maxHeapMb, MIN_ZAP_HEAP_MB);
    zapArgs.push(`-Xmx${safeHeapMb}m`);
  }

  // Windows can't CreateProcess a .bat/.cmd file directly (spawn throws
  // EINVAL) - it has to go through cmd.exe. Two Windows-only quirks to work
  // around here:
  //  1. Node mangles backslashes when the target executable is cmd.exe, so
  //     the path must use forward slashes (Windows accepts both).
  //  2. zap.bat references its own jar with a relative path, assuming it's
  //     launched from inside the ZAP install folder - so cwd must be set to
  //     that folder explicitly rather than inherited from this process.
  const zapDir = dirname(options.zapPath);
  const zapPathForShell = options.zapPath.replace(/\\/g, "/");
  const child =
    process.platform === "win32"
      ? spawn("cmd.exe", ["/c", "call", zapPathForShell, ...zapArgs], {
          detached: false,
          stdio: "ignore",
          windowsHide: true,
          cwd: zapDir,
        })
      : spawn(options.zapPath, zapArgs, { detached: false, stdio: "ignore", cwd: zapDir });
  managedProcesses.set(child.pid ?? -1, child);

  // The very first launch of a freshly-created home directory (see
  // getZapHomeDir() above) has ZAP fetch current versions of its add-ons
  // before it starts listening - measured at ~75s against a live install,
  // well past a 60s timeout. Every launch after that reuses the same home
  // directory and is fast again (~20-30s, just JVM startup).
  const started = await waitForZap(options.client, 150_000);
  if (!started) {
    killProcessTree(child);
    throw new Error(
      "Timed out waiting for OWASP ZAP to become ready. If this is the first scan after " +
        "installing or updating, ZAP may still be fetching its add-ons in the background - " +
        "wait a minute and try again.",
    );
  }
  return { started: true };
}

/**
 * On Windows, `child` here is `cmd.exe /c call zap.bat`, and zap.bat is
 * itself another cmd.exe that finally launches java.exe - child.kill() only
 * signals the immediate cmd.exe, leaving the real ZAP java process running
 * and holding the configured port. A prior timed-out attempt left exactly
 * that behind, silently blocking every later attempt from binding the same
 * port. taskkill's /T walks the whole process tree instead.
 */
function killProcessTree(child: ChildProcess): void {
  if (process.platform === "win32" && child.pid) {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill();
  }
}

async function pingZap(client: ZapClient): Promise<boolean> {
  try {
    await client.version();
    return true;
  } catch {
    return false;
  }
}

async function waitForZap(client: ZapClient, timeoutMs: number): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await pingZap(client)) return true;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return false;
}

export function shutdownManagedZapProcesses(): void {
  for (const child of managedProcesses.values()) {
    killProcessTree(child);
  }
  managedProcesses.clear();
}
