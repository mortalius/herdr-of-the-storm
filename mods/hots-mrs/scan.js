// New MR links in the Claude Code transcripts of some terminals, read on their machine from where the last
// read stopped. The status line wrapper's snapshot (extras/claude-code) names each terminal's transcript;
// a terminal without Claude Code has none and is skipped.
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh and mods/hots-pins/pins.js (TURNS: the same snapshot)
// #agent-guidance: always update in sync with mods/hots-tools/read.js (READ: the same snapshot and offset reading)
import { exec, window, settings } from "herdr";
import { mrsInLines } from "./mr.js";
import { encoded } from "./gitlab.js";

// argv[1]: [{term, path, offset}]. Prints {term: {path, offset, lines} | {error}}: the transcript's complete
// lines after offset (from 0 when the transcript is another one now) that name a merge request, without tool
// results; mrsInLines reads them.
const SCAN = String.raw`
import glob, json, os, sys
cache = os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache")
out = {}
for r in json.loads(sys.argv[1]):
    term = r["term"]
    try:
        inp = json.load(open(os.path.join(cache, "herdr-statusline", term), encoding="utf-8")).get("input") or {}
    except Exception:
        out[term] = {"error": "no-session"}; continue
    sid = inp.get("session_id") or ""
    path = inp.get("transcript_path") or (next(iter(glob.glob(os.path.expanduser(f"~/.claude/projects/*/{sid}.jsonl"))), "") if sid else "")
    if not path or not os.path.exists(path):
        out[term] = {"error": "no-transcript"}; continue
    off = (r.get("offset") or 0) if r.get("path") == path else 0
    if off > os.path.getsize(path):
        off = 0
    with open(path, "rb") as f:
        f.seek(off)
        data = f.read()
    end = data.rfind(b"\n") + 1
    lines = [l.decode("utf-8", "replace") for l in data[:end].split(b"\n") if b"merge_requests" in l and b'"tool_result"' not in l]
    out[term] = {"path": path, "offset": off + end, "lines": lines}
print(json.dumps(out, ensure_ascii=False))
`;

// SCAN for this computer on Windows without WSL (no python3 there: see AGENTS.md).
// #agent-guidance: always update in sync with SCAN above and extras/claude-code/herdr-statusline.ps1
const SCAN_PS = String.raw`$ProgressPreference = "SilentlyContinue"; [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($req)
$out = @{}
foreach ($r in @(ConvertFrom-Json $req)) {
  $term = [string]$r.term
  try { $inp = (Get-Content -LiteralPath (Join-Path $HOME ".cache\herdr-statusline\$term") -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json).input } catch { $out[$term] = @{ error = "no-session" }; continue }
  $sid = [string]$inp.session_id; $path = [string]$inp.transcript_path
  if (-not $path -and $sid) { $path = @(Get-ChildItem -Path (Join-Path $HOME ".claude\projects\*\$sid.jsonl") -ErrorAction SilentlyContinue)[0].FullName }
  if (-not $path -or -not (Test-Path -LiteralPath $path)) { $out[$term] = @{ error = "no-transcript" }; continue }
  $off = 0; if ([string]$r.path -eq $path) { $off = [long]$r.offset }
  # Claude Code keeps the transcript open for writing: share it.
  $fs = [IO.FileStream]::new($path, 'Open', 'Read', 'ReadWrite, Delete')
  if ($off -gt $fs.Length) { $off = 0 }
  [void]$fs.Seek($off, 'Begin')
  $buf = New-Object byte[] ($fs.Length - $off); $n = 0
  while ($n -lt $buf.Length) { $k = $fs.Read($buf, $n, $buf.Length - $n); if ($k -le 0) { break }; $n += $k }
  $fs.Close()
  $end = 0; if ($n -gt 0) { $end = [Array]::LastIndexOf($buf, [byte]10, $n - 1) + 1 }
  $lines = @(([Text.Encoding]::UTF8.GetString($buf, 0, $end) -split "\n") | Where-Object { $_.Contains('merge_requests') -and -not $_.Contains('"tool_result"') })
  $out[$term] = @{ path = $path; offset = $off + $end; lines = $lines }
}
[Console]::Out.WriteLine((ConvertTo-Json -Compress -Depth 4 -InputObject $out)) }`;

const nativeWindows = (machine) => !machine && window()?.platform === "windows" && !settings()?.wsl;

// targets: [{address, path, offset}] of one machine (null: this one). Returns {address: {path, offset, mrs} | {error}}.
export async function scanMachine(machine, targets) {
  const byTerm = new Map(), req = [];
  for (const t of targets) {
    const term = machine ? t.address.slice(machine.length + 1) : t.address;
    if (!/^[A-Za-z0-9_-]+$/.test(term)) continue;
    byTerm.set(term, t.address);
    req.push({ term, path: t.path ?? "", offset: t.offset ?? 0 });
  }
  if (!req.length) return {};
  const json = JSON.stringify(req);
  const r = nativeWindows(machine)
    ? await exec("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(`${SCAN_PS} '${json.replace(/'/g, "''")}'`)], { timeout: 30000 })
    : await exec("python3", ["-c", SCAN, json], { ...(machine ? { on: machine } : {}), timeout: 30000 });
  let out;
  try { out = JSON.parse(r.stdout); } catch { throw new Error((r.stderr || r.stdout || "no output").slice(0, 200)); }
  const result = {};
  for (const [term, v] of Object.entries(out ?? {})) {
    const address = byTerm.get(term);
    if (!address) continue;
    result[address] = v.error ? { error: v.error } : { path: v.path, offset: v.offset, mrs: mrsInLines((v.lines ?? []).join("\n")) };
  }
  return result;
}
