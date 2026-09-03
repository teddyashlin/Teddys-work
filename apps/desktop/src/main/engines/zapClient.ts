import type { ScanThoroughness } from "@shared";

export interface ZapClientOptions {
  host: string;
  port: number;
  apiKey: string;
}

/**
 * ZAP's own API is normally near-instant even mid-scan (it's served by a
 * separate handler thread from the actual scanning work), so a response
 * taking anywhere near this long means ZAP has stopped responding - e.g. it
 * deadlocked, is thrashing under GC pressure, or the JVM otherwise wedged.
 * Without this, `fetch()` has no timeout of its own and an unresponsive ZAP
 * would hang every poll loop forever with no error and no way to cancel.
 */
const REQUEST_TIMEOUT_MS = 30_000;

/** Thin wrapper over ZAP's JSON REST API (https://www.zaproxy.org/docs/api/). */
export class ZapClient {
  constructor(private readonly options: ZapClientOptions) {}

  private buildUrl(path: string, params: Record<string, string | number> = {}): string {
    const url = new URL(`http://${this.options.host}:${this.options.port}${path}`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }
    if (this.options.apiKey) {
      url.searchParams.set("apikey", this.options.apiKey);
    }
    return url.toString();
  }

  async get<T = unknown>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(this.buildUrl(path, params), { signal: controller.signal });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(
          `OWASP ZAP did not respond within ${REQUEST_TIMEOUT_MS / 1000}s while calling ${path}. ` +
            `ZAP may be overloaded, hung, or the JVM has stalled - check ZAP's own log (zap.log, in its ` +
            `home directory) for details, then try the scan again.`,
        );
      }
      // Node's fetch throws an opaque "fetch failed" TypeError for any
      // network-level failure, which gives no clue that ZAP is the thing
      // that's gone away - this happened for real when ZAP self-terminated
      // mid-scan (see docs/ARCHITECTURE.md), and "fetch failed" alone told
      // the user nothing actionable.
      throw new Error(
        `Lost connection to OWASP ZAP while calling ${path}. ZAP may have crashed or been closed - ` +
          `check ZAP's own log (zap.log, in its home directory) for details, then try the scan again.`,
      );
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      throw new Error(`ZAP API request failed (${response.status}): ${path}`);
    }
    return (await response.json()) as T;
  }

  async version(): Promise<string> {
    const result = await this.get<{ version: string }>("/JSON/core/view/version/");
    return result.version;
  }

  async newSession(name: string): Promise<void> {
    await this.get("/JSON/core/action/newSession/", { name, overwrite: "true" });
  }

  async accessUrl(url: string): Promise<void> {
    await this.get("/JSON/core/action/accessUrl/", { url });
  }

  async addReplacerRule(
    description: string,
    matchString: string,
    replacement: string,
  ): Promise<void> {
    // Replacer rules are global to the ZAP instance and outlive a single
    // scan/session, so remove any stale rule left over from a previous scan
    // that used the same description before re-adding it - otherwise ZAP
    // rejects the add with "already_exists".
    await this.removeReplacerRule(description).catch(() => undefined);
    await this.get("/JSON/replacer/action/addRule/", {
      description,
      enabled: "true",
      matchType: "REQ_HEADER",
      matchRegex: "false",
      matchString,
      replacement,
    });
  }

  async removeReplacerRule(description: string): Promise<void> {
    await this.get("/JSON/replacer/action/removeRule/", { description });
  }

  async spiderScan(url: string): Promise<string> {
    const result = await this.get<{ scan: string }>("/JSON/spider/action/scan/", {
      url,
      recurse: "true",
    });
    return result.scan;
  }

  async spiderStatus(scanId: string): Promise<number> {
    const result = await this.get<{ status: string }>("/JSON/spider/view/status/", {
      scanId,
    });
    return Number(result.status);
  }

  /**
   * ZAP's out-of-the-box active scan policy is MEDIUM strength / MEDIUM alert
   * threshold - noticeably more conservative than a real assessment calls
   * for, and the main reason findings can look thin. "maximum" maxes out
   * every policy category to HIGH strength / LOW threshold instead, which
   * finds substantially more but sends many more requests per injection
   * point - slower and more memory-hungry (more messages/alerts held by
   * ZAP). "standard" explicitly re-applies ZAP's own MEDIUM/MEDIUM default,
   * which matters because ZAP's policy is a live setting on the running
   * process, not per-scan - without this, a scan run after an earlier
   * "maximum" scan in the same session would silently inherit HIGH/LOW.
   * Enumerated dynamically (not a hardcoded named policy like ZAP's shipped
   * "Pen Test") since category IDs/names vary by install.
   */
  async configureActiveScanPolicy(thoroughness: ScanThoroughness): Promise<void> {
    const attackStrength = thoroughness === "maximum" ? "HIGH" : "MEDIUM";
    const alertThreshold = thoroughness === "maximum" ? "LOW" : "MEDIUM";
    const { policies } = await this.get<{
      policies: Array<{ id: string; name: string }>;
    }>("/JSON/ascan/view/policies/");

    for (const policy of policies) {
      await this.get("/JSON/ascan/action/setPolicyAttackStrength/", {
        id: policy.id,
        attackStrength,
      });
      await this.get("/JSON/ascan/action/setPolicyAlertThreshold/", {
        id: policy.id,
        alertThreshold,
      });
    }
  }

  async activeScan(url: string): Promise<string> {
    const result = await this.get<{ scan: string }>("/JSON/ascan/action/scan/", {
      url,
      recurse: "true",
      inScopeOnly: "false",
    });
    return result.scan;
  }

  async activeScanStatus(scanId: string): Promise<number> {
    const result = await this.get<{ status: string }>("/JSON/ascan/view/status/", { scanId });
    return Number(result.status);
  }

  async pendingPassiveScanRecords(): Promise<number> {
    const result = await this.get<{ recordsToScan: string }>(
      "/JSON/pscan/view/recordsToScan/",
    );
    return Number(result.recordsToScan);
  }

  async alertsForUrl(baseUrl: string): Promise<ZapAlert[]> {
    const result = await this.get<{ alerts: ZapAlert[] }>("/JSON/core/view/alerts/", {
      baseurl: baseUrl,
    });
    return result.alerts;
  }

  async stopAllScans(): Promise<void> {
    await Promise.allSettled([
      this.get("/JSON/spider/action/stopAllScans/"),
      this.get("/JSON/ascan/action/stopAllScans/"),
    ]);
  }

  /**
   * Several ZAP actions (setAuthenticationMethod, setAuthenticationCredentials)
   * take a single opaque "config params" value that is itself a tiny
   * query-string (e.g. "loginUrl=...&loginRequestData=..."). Because it gets
   * passed as one value inside our own outer query string, any `&`/`=`
   * belonging to the inner fields must be encoded once here - the outer
   * encoding is then applied automatically by buildUrl()'s URLSearchParams.
   * Skipping this layer causes ZAP to silently drop the nested fields
   * (verified directly against a running instance - loginRequestData came
   * back empty until this encoding was added).
   */
  private buildNestedConfigParams(fields: Record<string, string>): string {
    return Object.entries(fields)
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
      .join("&");
  }

  async newContext(contextName: string): Promise<string> {
    const result = await this.get<{ contextId: string }>("/JSON/context/action/newContext/", {
      contextName,
    });
    return result.contextId;
  }

  async removeContext(contextName: string): Promise<void> {
    await this.get("/JSON/context/action/removeContext/", { contextName }).catch(() => undefined);
  }

  async includeContextInScope(contextName: string, regex: string): Promise<void> {
    await this.get("/JSON/context/action/includeInContext/", { contextName, regex });
  }

  async setFormBasedAuthentication(
    contextId: string,
    loginUrl: string,
    loginRequestFields: Record<string, string>,
  ): Promise<void> {
    const authMethodConfigParams = this.buildNestedConfigParams({
      loginUrl,
      loginRequestData: this.buildNestedConfigParams(loginRequestFields),
    });
    await this.get("/JSON/authentication/action/setAuthenticationMethod/", {
      contextId,
      authMethodName: "formBasedAuthentication",
      authMethodConfigParams,
    });
  }

  /** loggedOutIndicatorRegex should match something present ONLY when not authenticated (e.g. the login form itself). */
  async setLoggedOutIndicator(contextId: string, loggedOutIndicatorRegex: string): Promise<void> {
    await this.get("/JSON/authentication/action/setLoggedOutIndicator/", {
      contextId,
      loggedOutIndicatorRegex,
    });
  }

  async newUser(contextId: string, name: string): Promise<string> {
    const result = await this.get<{ userId: string }>("/JSON/users/action/newUser/", {
      contextId,
      name,
    });
    return result.userId;
  }

  async setUserCredentials(
    contextId: string,
    userId: string,
    credentialFields: Record<string, string>,
  ): Promise<void> {
    await this.get("/JSON/users/action/setAuthenticationCredentials/", {
      contextId,
      userId,
      authCredentialsConfigParams: this.buildNestedConfigParams(credentialFields),
    });
  }

  async setUserEnabled(contextId: string, userId: string, enabled: boolean): Promise<void> {
    await this.get("/JSON/users/action/setUserEnabled/", {
      contextId,
      userId,
      enabled: String(enabled),
    });
  }

  async setForcedUser(contextId: string, userId: string): Promise<void> {
    await this.get("/JSON/forcedUser/action/setForcedUser/", { contextId, userId });
  }

  async setForcedUserModeEnabled(enabled: boolean): Promise<void> {
    await this.get("/JSON/forcedUser/action/setForcedUserModeEnabled/", {
      boolean: String(enabled),
    });
  }

  /** All URLs ZAP has observed for the current session - used to discover fuzz targets from the crawl already performed. */
  async siteUrls(): Promise<string[]> {
    const result = await this.get<{ urls: string[] }>("/JSON/core/view/urls/");
    return result.urls;
  }

  /**
   * The AJAX Spider drives a real browser (Firefox/Chrome via the selenium
   * add-on) so it can execute JavaScript and discover client-rendered routes
   * the traditional Spider can't see at all - confirmed live: found results
   * from a page in seconds. Unauthenticated variant.
   */
  async ajaxSpiderScan(url: string): Promise<void> {
    await this.get("/JSON/ajaxSpider/action/scan/", { url, inScope: "false" });
  }

  /** Lets the AJAX Spider self-stop after N minutes instead of us force-stopping it (which doesn't immediately release its browser process - see ajaxSpiderStop()). Confirmed live: param name is "Integer". */
  async setAjaxSpiderMaxDurationMinutes(minutes: number): Promise<void> {
    await this.get("/JSON/ajaxSpider/action/setOptionMaxDuration/", { Integer: minutes });
  }

  /** Same as ajaxSpiderScan but re-authenticates as the given context/user throughout - confirmed as a real action against a live instance. */
  async ajaxSpiderScanAsUser(contextName: string, userName: string, url: string): Promise<void> {
    await this.get("/JSON/ajaxSpider/action/scanAsUser/", { contextName, userName, url });
  }

  async ajaxSpiderStatus(): Promise<"running" | "stopped"> {
    const result = await this.get<{ status: string }>("/JSON/ajaxSpider/view/status/");
    return result.status === "running" ? "running" : "stopped";
  }

  async ajaxSpiderResultsCount(): Promise<number> {
    const result = await this.get<{ numberOfResults: string }>("/JSON/ajaxSpider/view/numberOfResults/");
    return Number(result.numberOfResults);
  }

  /**
   * Stopping mid-run does not immediately release the browser processes it
   * spawned (verified live: geckodriver/firefox lingered briefly after a
   * bare stop call, though a full ZAP shutdown does clean them up). Callers
   * should poll ajaxSpiderStatus() afterward rather than assume this alone
   * is enough - this app never kills browser processes directly, since that
   * risks killing a user's own unrelated Firefox windows.
   */
  async ajaxSpiderStop(): Promise<void> {
    await this.get("/JSON/ajaxSpider/action/stop/");
  }

  /**
   * Paginated HTTP history, optionally filtered to one site - used to
   * discover POST form submissions (with their body) that the crawl
   * observed, since siteUrls() only exposes GET query parameters.
   */
  async messagesForSite(baseUrl: string, start: number, count: number): Promise<ZapMessage[]> {
    const result = await this.get<{ messages: ZapMessage[] }>("/JSON/core/view/messages/", {
      baseurl: baseUrl,
      start,
      count,
    });
    return result.messages;
  }

  /** Imports every endpoint from an OpenAPI/Swagger spec into the site tree, regardless of whether the crawler would ever find them by browsing. */
  async importOpenApiSpec(specUrl: string, targetUrl: string): Promise<void> {
    await this.get("/JSON/openapi/action/importUrl/", { url: specUrl, hostOverride: targetUrl });
  }
}

export interface ZapMessage {
  requestHeader: string;
  requestBody: string;
  responseHeader?: string;
  /** Epoch milliseconds as a string, as ZAP returns it - lets callers exclude messages ZAP generated itself (e.g. active-scan attack traffic) rather than organic crawl traffic. */
  timestamp?: string;
}

export interface ZapAlert {
  alert: string;
  risk: string;
  confidence: string;
  url: string;
  description: string;
  evidence?: string;
  solution?: string;
  reference?: string;
  cweid?: string;
  id?: string;
  alertRef?: string;
  /** The request parameter/header ZAP flagged, e.g. "Content-Security-Policy" - ZAP's own alert detail "Parameter" field. */
  param?: string;
  /** The exact value ZAP found (a header's raw content for a passive rule, or the payload sent for an active one) - ZAP's "Attack" field. */
  attack?: string;
  /** WASC threat classification ID - ZAP's "WASC ID" field. */
  wascid?: string;
  /** "1" for a passive-scan rule, "2" for active - used to build the human-readable "Source" label (e.g. "Passive (10055 - CSP)"). */
  sourceid?: string;
}
