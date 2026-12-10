// The tool calls of a terminal's Claude Code session, read on its machine from where the last read stopped.
// The status line wrapper's snapshot (extras/claude-code) names the terminal's transcript; a terminal without
// Claude Code has none.
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh and mods/hots-mrs/scan.js (SCAN: the same snapshot)
import { exec, window, settings } from "herdr";

// argv[1]: {term, path, offset}. Prints {path, session, offset, items} | {error}: the transcript's complete lines
// after offset (from 0 when the transcript is another one now) as compact items, oldest first:
//   {k: "p", text, ts}                     a prompt (a turn starts)
//   {k: "u", id, name, input, ts}          a tool call; input's strings cut to 600 characters
//   {k: "r", id, err, text, ts}            its result; text cut to 1200 characters
// Subagents' own calls (sidechains) are left out: the Agent call stands for them.
const READ = String.raw`
import glob, json, os, sys
r = json.loads(sys.argv[1])
cache = os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache")
try:
    inp = json.load(open(os.path.join(cache, "herdr-statusline", r["term"]), encoding="utf-8")).get("input") or {}
except Exception:
    print(json.dumps({"error": "no-session"})); sys.exit()
sid = inp.get("session_id") or ""
path = inp.get("transcript_path") or (next(iter(glob.glob(os.path.expanduser(f"~/.claude/projects/*/{sid}.jsonl"))), "") if sid else "")
if not path or not os.path.exists(path):
    print(json.dumps({"error": "no-transcript"})); sys.exit()
off = (r.get("offset") or 0) if r.get("path") == path else 0
if off > os.path.getsize(path):
    off = 0
with open(path, "rb") as f:
    f.seek(off)
    data = f.read()
end = data.rfind(b"\n") + 1

def cut(v, n):
    if isinstance(v, str):
        return v if len(v) <= n else v[:n] + "…"
    if isinstance(v, dict):
        return {k: cut(x, n) for k, x in list(v.items())[:24]}
    if isinstance(v, list):
        return [cut(x, n) for x in v[:12]]
    return v

def text_of(c):
    if isinstance(c, str):
        return c
    if isinstance(c, list):
        out = []
        for b in c:
            if not isinstance(b, dict):
                continue
            if b.get("type") == "text":
                out.append(b.get("text", ""))
            elif b.get("type") == "image":
                out.append("[image]")
            elif b.get("type") == "tool_reference":
                out.append(b.get("tool_name", ""))
        return "\n".join(out)
    return ""

items = []
for raw in data[:end].split(b"\n"):
    if b'"tool_use"' not in raw and b'"tool_result"' not in raw and b'"type":"user"' not in raw:
        continue
    try:
        d = json.loads(raw)
    except Exception:
        continue
    if d.get("isSidechain") or d.get("type") not in ("user", "assistant"):
        continue
    ts = d.get("timestamp", "")
    c = (d.get("message") or {}).get("content")
    if d["type"] == "assistant":
        for b in c if isinstance(c, list) else []:
            if b.get("type") == "tool_use":
                items.append({"k": "u", "id": b.get("id"), "name": b.get("name", "?"), "input": cut(b.get("input") or {}, 600), "ts": ts})
        continue
    if isinstance(c, list) and any(isinstance(b, dict) and b.get("type") == "tool_result" for b in c):
        for b in c:
            if isinstance(b, dict) and b.get("type") == "tool_result":
                items.append({"k": "r", "id": b.get("tool_use_id"), "err": bool(b.get("is_error")), "text": cut(text_of(b.get("content")).strip(), 1200), "ts": ts})
        continue
    if d.get("isMeta") or d.get("isCompactSummary"):
        continue
    t = text_of(c).strip()
    if not t or t.startswith("<local-command-") or t.startswith("<system-reminder>"):
        continue
    if "<command-name>" in t:
        name = t.split("<command-name>", 1)[1].split("<", 1)[0].strip()
        args = t.split("<command-args>", 1)[1].split("</command-args>", 1)[0].strip() if "<command-args>" in t else ""
        t = (name + " " + args).strip()
    items.append({"k": "p", "text": cut(t, 300), "ts": ts})
print(json.dumps({"path": path, "session": sid, "offset": off + end, "items": items[-6000:]}, ensure_ascii=False))
`;

// READ for this computer on Windows without WSL (no python3 there: see AGENTS.md).
// #agent-guidance: always update in sync with READ above and extras/claude-code/herdr-statusline.ps1
const READ_PS = String.raw`$ProgressPreference = "SilentlyContinue"; [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($req)
$r = ConvertFrom-Json $req
$o = [Console]::Out
try { $inp = (Get-Content -LiteralPath (Join-Path $HOME ".cache\herdr-statusline\$($r.term)") -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json).input } catch { $o.WriteLine('{"error":"no-session"}'); return }
$sid = [string]$inp.session_id; $path = [string]$inp.transcript_path
if (-not $path -and $sid) { $path = @(Get-ChildItem -Path (Join-Path $HOME ".claude\projects\*\$sid.jsonl") -ErrorAction SilentlyContinue)[0].FullName }
if (-not $path -or -not (Test-Path -LiteralPath $path)) { $o.WriteLine('{"error":"no-transcript"}'); return }
$off = 0; if ([string]$r.path -eq $path) { $off = [long]$r.offset }
# Claude Code keeps the transcript open for writing: share it.
$fs = [IO.FileStream]::new($path, 'Open', 'Read', 'ReadWrite, Delete')
if ($off -gt $fs.Length) { $off = 0 }
[void]$fs.Seek($off, 'Begin')
$buf = New-Object byte[] ($fs.Length - $off); $n = 0
while ($n -lt $buf.Length) { $k = $fs.Read($buf, $n, $buf.Length - $n); if ($k -le 0) { break }; $n += $k }
$fs.Close()
$end = 0; if ($n -gt 0) { $end = [Array]::LastIndexOf($buf, [byte]10, $n - 1) + 1 }
$o.WriteLine((ConvertTo-Json -Compress -InputObject @{ path = $path; session = $sid; offset = $off + $end }))
# The lines that can hold an item, as they are; readLines below makes the items. A line over 64 KB is a big result
# (a file read): its head is enough for the result's first 1200 characters, and the cut line is read by pattern.
foreach ($l in ([Text.Encoding]::UTF8.GetString($buf, 0, $end) -split "\n")) {
  if (-not ($l.Contains('"tool_use"') -or $l.Contains('"tool_result"') -or $l.Contains('"type":"user"'))) { continue }
  if ($l.Length -gt 65536) { $l = $l.Substring(0, 65536) }
  $o.WriteLine($l)
} }`;

const nativeWindows = (machine) => !machine && window()?.platform === "windows" && !settings()?.wsl;
const encoded = (script) => {
  const bytes = new Uint8Array(script.length * 2);
  for (let i = 0; i < script.length; i++) { const c = script.charCodeAt(i); bytes[2 * i] = c & 255; bytes[2 * i + 1] = c >> 8; }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

const cut = (v, n) => {
  if (typeof v === "string") return v.length <= n ? v : v.slice(0, n) + "…";
  if (Array.isArray(v)) return v.slice(0, 12).map((x) => cut(x, n));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).slice(0, 24).map(([k, x]) => [k, cut(x, n)]));
  return v;
};
const textOf = (c) => typeof c === "string" ? c : Array.isArray(c)
  ? c.map((b) => b?.type === "text" ? b.text ?? "" : b?.type === "image" ? "[image]" : b?.type === "tool_reference" ? b.tool_name ?? "" : "").filter((x) => x !== "").join("\n")
  : "";

// The items of READ, from READ_PS's lines. A line cut at 64 KB is a single tool result: its id, error flag and the
// start of its text are taken by pattern.
function readLines(lines) {
  const items = [];
  for (const raw of lines) {
    let d;
    try { d = JSON.parse(raw); } catch {
      const id = /"tool_use_id":"([^"]+)"/.exec(raw)?.[1], ts = /"timestamp":"([^"]+)"/.exec(raw)?.[1] ?? "";
      const text = /"content":"((?:[^"\\]|\\.)*)/.exec(raw)?.[1];
      if (id) items.push({ k: "r", id, err: /"is_error":true/.test(raw), text: cut(text ? text.replace(/\\n/g, "\n").replace(/\\"/g, "\"") : "", 1200), ts });
      continue;
    }
    if (d.isSidechain || (d.type !== "user" && d.type !== "assistant")) continue;
    const ts = d.timestamp ?? "", c = d.message?.content;
    if (d.type === "assistant") {
      for (const b of Array.isArray(c) ? c : []) if (b?.type === "tool_use") items.push({ k: "u", id: b.id, name: b.name ?? "?", input: cut(b.input ?? {}, 600), ts });
      continue;
    }
    if (Array.isArray(c) && c.some((b) => b?.type === "tool_result")) {
      for (const b of c) if (b?.type === "tool_result") items.push({ k: "r", id: b.tool_use_id, err: Boolean(b.is_error), text: cut(textOf(b.content).trim(), 1200), ts });
      continue;
    }
    if (d.isMeta || d.isCompactSummary) continue;
    let t = textOf(c).trim();
    if (!t || t.startsWith("<local-command-") || t.startsWith("<system-reminder>")) continue;
    if (t.includes("<command-name>")) {
      const name = t.split("<command-name>")[1].split("<")[0].trim();
      const args = t.includes("<command-args>") ? t.split("<command-args>")[1].split("</command-args>")[0].trim() : "";
      t = `${name} ${args}`.trim();
    }
    items.push({ k: "p", text: cut(t, 300), ts });
  }
  return items.slice(-6000);
}

// The new items of one terminal's session. address: the terminal; from: {path, offset} of the last read.
// Returns {path, session, offset, items} or {error}.
export async function readCalls(address, from) {
  const machine = address.includes("/") ? address.split("/")[0] : null;
  const term = machine ? address.slice(machine.length + 1) : address;
  if (!/^[A-Za-z0-9_-]+$/.test(term)) return { error: "bad-terminal" };
  const json = JSON.stringify({ term, path: from?.path ?? "", offset: from?.offset ?? 0 });
  if (nativeWindows(machine)) {
    const r = await exec("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(`${READ_PS} '${json.replace(/'/g, "''")}'`)], { timeout: 30000 });
    const [head, ...lines] = (r.stdout ?? "").split(/\r?\n/).filter(Boolean);
    let h;
    try { h = JSON.parse(head); } catch { throw new Error((r.stderr || r.stdout || "no output").slice(0, 200)); }
    return h.error ? h : { ...h, items: readLines(lines) };
  }
  const r = await exec("python3", ["-c", READ, json], { ...(machine ? { on: machine } : {}), timeout: 30000 });
  try { return JSON.parse(r.stdout); } catch { throw new Error((r.stderr || r.stdout || "no output").slice(0, 200)); }
}
