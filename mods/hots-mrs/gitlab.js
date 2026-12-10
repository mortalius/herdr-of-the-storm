// GitLab's REST API for one MR: its state and its approvals. The token is looked up by its host on this computer:
// git's credential helpers first (`git credential fill`, e.g. ~/.git-credentials), then GITLAB_TOKEN or
// GITLAB_ACCESS_TOKEN, but only when GITLAB_HOST names that host (glab's variables), so one GitLab's token never
// goes to another. It lives in this object's memory only: never in shared, localStorage or a notification.
import { exec, window, settings } from "herdr";
import { summarize, apiBase } from "./mr.js";

const TOKEN_SH = String.raw`h=$1; p=$2
t=$(printf 'protocol=%s\nhost=%s\n\n' "$p" "$h" | GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never git credential fill 2>/dev/null | sed -n 's/^password=//p')
g=$(printf %s "$GITLAB_HOST" | sed -e 's#^[a-z]*://##' -e 's#/*$##')
if [ -z "$t" ] && [ -n "$g" ] && [ "$g" = "$h" ]; then t=$GITLAB_TOKEN; [ -n "$t" ] || t=$GITLAB_ACCESS_TOKEN; fi
printf %s "$t"`;

// The same for this computer on Windows without WSL (no sh there: see AGENTS.md).
// #agent-guidance: always update in sync with TOKEN_SH above
const TOKEN_PS = String.raw`$ProgressPreference = "SilentlyContinue"; [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($h, $p)
$env:GIT_TERMINAL_PROMPT = "0"; $env:GCM_INTERACTIVE = "never"; $t = ""
try { $t = ((("protocol=$p", "host=$h", "", "") -join [char]10) | git credential fill 2>$null | Where-Object { $_ -like "password=*" } | Select-Object -First 1) -replace "^password=", "" } catch {}
$g = ([string]$env:GITLAB_HOST) -replace "^[a-z]*://", "" -replace "/*$", ""
if (-not $t -and $g -and $g -eq $h) { $t = if ($env:GITLAB_TOKEN) { $env:GITLAB_TOKEN } else { [string]$env:GITLAB_ACCESS_TOKEN } }
[Console]::Out.Write($t) }`;

const nativeWindows = () => window()?.platform === "windows" && !settings()?.wsl;

// -EncodedCommand: base64 of the script's UTF-16LE, so no quote of it meets Windows' command line rules.
// #agent-guidance: always update in sync with mods/hots-pins/pins.js (encoded)
export function encoded(script) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", bytes = [];
  for (let i = 0; i < script.length; i++) { const c = script.charCodeAt(i); bytes.push(c & 255, c >> 8); }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[n >> 18] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? abc[n & 63] : "=");
  }
  return out;
}

async function lookUpToken(host, scheme) {
  if (!/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) return "";
  const r = nativeWindows()
    ? await exec("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(`${TOKEN_PS} '${host}' '${scheme}'`)], { timeout: 15000 })
    : await exec("sh", ["-c", TOKEN_SH, "sh", host, scheme], { timeout: 15000 });
  return (r.stdout ?? "").trim();
}

// A failed lookup is tried again after this long, not on every refresh.
const RETRY_TOKEN = 5 * 60 * 1000;

export class GitLab {
  constructor() {
    // host → {token, header: "private" | "bearer" | null, at}
    this.hosts = new Map();
  }

  async auth(mr) {
    const known = this.hosts.get(mr.host);
    if (known && (known.token || Date.now() - known.at < RETRY_TOKEN)) return known;
    let token = "";
    try { token = await lookUpToken(mr.host, mr.scheme ?? "https"); } catch {}
    const entry = { token, header: known?.header ?? null, at: Date.now() };
    this.hosts.set(mr.host, entry);
    return entry;
  }

  // A personal or project access token goes in PRIVATE-TOKEN, an OAuth token (some credential helpers store
  // one) as a Bearer: the first that GitLab takes is kept for the host.
  async get(url, auth, method = "GET") {
    const kinds = auth.header ? [auth.header] : ["private", "bearer"];
    let r;
    for (const kind of kinds) {
      const headers = { Accept: "application/json" };
      if (auth.token) headers[kind === "private" ? "PRIVATE-TOKEN" : "Authorization"] = kind === "private" ? auth.token : `Bearer ${auth.token}`;
      r = await fetch(url, { method, headers });
      if (r.status !== 401 || !auth.token) {
        if (r.ok && auth.token) auth.header = kind;
        break;
      }
    }
    return r;
  }

  // {info} or {error}: the MR's card data, or why it could not be read.
  async read(mr) {
    const auth = await this.auth(mr), base = apiBase(mr);
    let r;
    try { r = await this.get(base, auth); } catch (e) { return { error: `GitLab is unreachable: ${String(e).slice(0, 120)}`, offline: true }; }
    if (r.status === 401 || r.status === 403) {
      return { error: auth.token ? `GitLab refused the token for ${mr.host} (${r.status})` : `No token for ${mr.host}`, noToken: !auth.token };
    }
    // GitLab answers 404 for a project the token can't see, too.
    if (r.status === 404) return { error: auth.token ? "Not found, or this token can't see it (404)" : `No token for ${mr.host}: not found without one`, noToken: !auth.token };
    if (!r.ok) return { error: `GitLab answered ${r.status}` };
    const data = await r.json();
    let approvals = null;
    try {
      const a = await this.get(`${base}/approvals`, auth);
      if (a.ok) approvals = await a.json();
    } catch {}
    return { info: summarize(data, approvals) };
  }

  // Approves the MR as the token's owner (op "approve"), or takes that approval back ("unapprove"). {ok} or {error}
  // with GitLab's reason: approving needs a token with the `api` scope; a project can forbid approving one's own MR.
  async approve(mr, op) {
    const auth = await this.auth(mr);
    if (!auth.token) return { error: `No token for ${mr.host}` };
    let r;
    try { r = await this.get(`${apiBase(mr)}/${op === "unapprove" ? "unapprove" : "approve"}`, auth, "POST"); }
    catch (e) { return { error: `GitLab is unreachable: ${String(e).slice(0, 120)}` }; }
    if (r.ok) return { ok: true };
    let why = "";
    try {
      const d = await r.json();
      why = d?.message ?? d?.error_description ?? d?.error ?? "";
      if (typeof why !== "string") why = JSON.stringify(why);
    } catch {}
    if (r.status === 403 && /scope/i.test(why)) why = "the token needs the api scope";
    return { error: `GitLab refused (${r.status})${why ? `: ${why.slice(0, 200)}` : ""}` };
  }
}
