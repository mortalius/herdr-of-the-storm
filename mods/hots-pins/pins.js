// Pinned agent answers: one Markdown file each in <appHome>/pins/, the answer as Claude Code wrote it,
// taken from the session's transcript on the terminal's machine.
import * as fs from "fs/promises";
import { exec, appHome, agents, setShared, window, settings } from "herdr";

export const REV = "hots-pins.rev";
const HEAD = /^<!-- herdr-pin (\{.*\}) -->\n/;
const dir = () => `${appHome()}/pins`;

// Prints the session's last turns as JSON: {session_id, cwd, turns: [{prompt, ts, blocks, final}]}.
// A turn runs from one prompt to the next; `blocks` are its text replies in order, `final` the first one
// after its last tool call (the answer, the earlier ones being the agent's notes between tools).
// The snapshot comes from extras/claude-code/herdr-statusline.sh.
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh
// #agent-guidance: always update in sync with windowsTurns below (the same reading in JavaScript)
const TURNS = String.raw`
import glob, json, os, sys
term = sys.argv[1]
snap = os.path.join(os.environ.get("XDG_CACHE_HOME") or os.path.expanduser("~/.cache"), "herdr-statusline", term)
try:
    inp = json.loads(open(snap, encoding="utf-8").read()).get("input") or {}
except Exception:
    print(json.dumps({"error": "no-session"})); sys.exit()
sid = inp.get("session_id") or ""
path = inp.get("transcript_path") or next(iter(glob.glob(os.path.expanduser(f"~/.claude/projects/*/{sid}.jsonl"))), "")
if not path or not os.path.exists(path):
    print(json.dumps({"error": "no-transcript", "session_id": sid})); sys.exit()
turns, cur = [], None
for line in open(path, encoding="utf-8", errors="replace"):
    try:
        d = json.loads(line)
    except Exception:
        continue
    if d.get("isSidechain") or d.get("type") not in ("user", "assistant"):
        continue
    c = (d.get("message") or {}).get("content")
    if d["type"] == "user":
        if d.get("isMeta") or d.get("isCompactSummary"):
            continue
        if isinstance(c, list):
            if any(b.get("type") == "tool_result" for b in c):
                continue
            c = "\n".join(b.get("text", "") for b in c if b.get("type") == "text")
        if not isinstance(c, str) or c.startswith("<local-command-") or not c.strip():
            continue
        cur = {"prompt": c.strip()[:400], "ts": d.get("timestamp", ""), "blocks": [], "final": 0}
        turns.append(cur)
    elif cur is not None and isinstance(c, list):
        for b in c:
            if b.get("type") == "tool_use":
                cur["final"] = len(cur["blocks"])
            elif b.get("type") == "text" and b.get("text", "").strip():
                cur["blocks"].append(b["text"])
                cur["ts"] = d.get("timestamp", cur["ts"])
turns = [t for t in turns if t["blocks"]][-int(sys.argv[2]):]
for t in turns:
    t["final"] = min(t["final"], len(t["blocks"]) - 1)
print(json.dumps({"session_id": sid, "cwd": inp.get("cwd") or "", "turns": turns}, ensure_ascii=False))
`;

// TURNS for this computer on Windows without WSL, where python3 is at most the Store's stub and fs may read only
// under the app home. Windows PowerShell prints the snapshot's {session_id, cwd} of extras/claude-code/herdr-statusline.ps1
// (or {error}), then the transcript's lines without tool results (their user lines are skipped anyway, and they
// are the bulk), the last 6 MB of them to stay under exec's 8 MiB; windowsTurns reads them as TURNS does.
// #agent-guidance: always update in sync with TURNS above and extras/claude-code/herdr-statusline.ps1
const WINDOWS_TURNS = `$ProgressPreference = "SilentlyContinue"; [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($term)
$o = [Console]::Out
$snap = Join-Path $HOME ".cache\\herdr-statusline\\$term"
try { $inp = (Get-Content -LiteralPath $snap -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json).input } catch { $o.WriteLine('{"error":"no-session"}'); return }
$sid = [string]$inp.session_id; $path = [string]$inp.transcript_path
if (-not $path -and $sid) { $path = @(Get-ChildItem -Path (Join-Path $HOME ".claude\\projects\\*\\$sid.jsonl") -ErrorAction SilentlyContinue)[0].FullName }
if (-not $path -or -not (Test-Path -LiteralPath $path)) { $o.WriteLine((ConvertTo-Json -Compress -InputObject @{ error = "no-transcript"; session_id = $sid })); return }
$o.WriteLine((ConvertTo-Json -Compress -InputObject @{ session_id = $sid; cwd = [string]$inp.cwd }))
# Claude Code keeps the transcript open for writing: share it.
$r = [IO.StreamReader]::new([IO.FileStream]::new($path, 'Open', 'Read', 'ReadWrite, Delete'), [Text.Encoding]::UTF8)
$lines = [Collections.Generic.List[string]]::new()
while ($null -ne ($l = $r.ReadLine())) { if (-not $l.Contains('"type":"tool_result"')) { $lines.Add($l) } }
$r.Close()
$i = $lines.Count; $size = 0
while ($i -gt 0 -and $size + [Text.Encoding]::UTF8.GetByteCount($lines[$i - 1]) -lt 6000000) { $i--; $size += [Text.Encoding]::UTF8.GetByteCount($lines[$i]) }
for (; $i -lt $lines.Count; $i++) { $o.WriteLine($lines[$i]) }
}`;

// -EncodedCommand: base64 of the script's UTF-16LE, so no quote of it meets Windows' command line rules.
function encoded(script) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", bytes = [];
  for (let i = 0; i < script.length; i++) { const c = script.charCodeAt(i); bytes.push(c & 255, c >> 8); }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[n >> 18] + abc[(n >> 12) & 63] + (i + 1 < bytes.length ? abc[(n >> 6) & 63] : "=") + (i + 2 < bytes.length ? abc[n & 63] : "=");
  }
  return out;
}

async function windowsTurns(term, count) {
  if (!/^[A-Za-z0-9_-]+$/.test(term)) return { error: "no-session" };
  const r = await exec("powershell", ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded(`${WINDOWS_TURNS} '${term}'`)], { timeout: 20000 })
    .catch((e) => ({ stdout: "", stderr: String(e) }));
  const [head, ...lines] = r.stdout.split(/\r?\n/);
  let inp;
  try { inp = JSON.parse(head); } catch { return { error: "failed", detail: (r.stderr || r.stdout).slice(0, 200) }; }
  if (inp.error) return inp;
  let turns = [], cur = null;
  for (const line of lines) {
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    if (!d || d.isSidechain || (d.type !== "user" && d.type !== "assistant")) continue;
    let c = d.message?.content;
    if (d.type === "user") {
      if (d.isMeta || d.isCompactSummary) continue;
      if (Array.isArray(c)) {
        if (c.some((b) => b?.type === "tool_result")) continue;
        c = c.filter((b) => b?.type === "text").map((b) => b.text ?? "").join("\n");
      }
      if (typeof c !== "string" || c.startsWith("<local-command-") || !c.trim()) continue;
      cur = { prompt: c.trim().slice(0, 400), ts: d.timestamp ?? "", blocks: [], final: 0 };
      turns.push(cur);
    } else if (cur && Array.isArray(c)) {
      for (const b of c) {
        if (b?.type === "tool_use") cur.final = cur.blocks.length;
        else if (b?.type === "text" && (b.text ?? "").trim()) { cur.blocks.push(b.text); cur.ts = d.timestamp ?? cur.ts; }
      }
    }
  }
  turns = turns.filter((t) => t.blocks.length).slice(-count);
  for (const t of turns) t.final = Math.min(t.final, t.blocks.length - 1);
  return { session_id: inp.session_id || "", cwd: inp.cwd || "", turns };
}

// A terminal's Claude session, newest turn last, read on the terminal's machine (`box/t13` runs on the machine `box`,
// `t13` here). Needs python3 there and the status line wrapper of extras/claude-code; this computer on Windows
// without WSL reads it with fs instead (windowsTurns).
export async function sessionTurns(address, count = 40) {
  const [machine, term] = address.includes("/") ? address.split("/") : [null, address];
  let out;
  if (!machine && window()?.platform === "windows" && !settings()?.wsl) {
    out = await windowsTurns(term, count);
    if (out.error === "failed") return { error: `Could not read the session: ${out.detail}` };
  } else {
    const r = await exec("python3", ["-c", TURNS, term, String(count)], { ...(machine ? { on: machine } : {}), timeout: 20000 }).catch((e) => ({ stdout: "", stderr: String(e) }));
    try { out = JSON.parse(r.stdout); } catch { return { error: `Could not read the session: ${(r.stderr || r.stdout).slice(0, 200)}` }; }
  }
  if (out.error === "no-session") return { error: "No Claude Code session in this terminal yet (it shows up after the first answer)." };
  if (out.error === "no-transcript") return { error: "The session's transcript was not found." };
  return { ...out, machine, address };
}

// The answer of a turn: its text after the last tool call.
export const answer = (turn) => turn.blocks.slice(turn.final).join("\n\n");

// Letters and digits only: the terminal shows Markdown rendered (no ** or #, wrapped and indented lines).
const bare = (s) => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

// The answer holding the selected text, newest first; null when it's in none or too short to tell.
// A selection in an earlier note of a turn pins that note, one in the answer pins the whole answer.
export function findSelected(turns, selected) {
  const needle = bare(selected);
  if (needle.length < 12) return null;
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    for (let b = t.blocks.length - 1; b >= 0; b--)
      if (bare(t.blocks[b]).includes(needle)) return { turn: t, markdown: b >= t.final ? answer(t) : t.blocks[b] };
  }
  return null;
}

export function titleOf(markdown) {
  const line = markdown.split("\n").map((l) => l.trim()).find((l) => /[\p{L}\p{N}]/u.test(l)) ?? "";
  return line.replace(/^[#>*\-+\d.\s]+/, "").replace(/[*_`]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").slice(0, 160);
}

// Who answered, as the sidebar names it: the agent's title (its session name) and space.
function whoOf(address) {
  const a = agents().find((x) => x.address === address);
  const title = (a?.title ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").trim();
  return { session: title && title !== "Claude Code" ? title : a?.tab_name || address, space: a?.space_name ?? "" };
}

export async function savePin(session, turn, markdown) {
  const now = Date.now(), id = `${now}-${Math.random().toString(36).slice(2, 6)}`;
  const meta = {
    id, created: now, answered: turn.ts, title: titleOf(markdown), prompt: turn.prompt,
    ...whoOf(session.address), terminal: session.address, session_id: session.session_id, cwd: session.cwd,
  };
  await fs.mkdir(dir(), { recursive: true });
  await fs.writeFile(`${dir()}/${id}.md`, `<!-- herdr-pin ${JSON.stringify(meta)} -->\n${markdown}\n`);
  setShared(REV, now);
  return meta;
}

export async function listPins() {
  if (!(await fs.exists(dir()))) return [];
  const names = (await fs.readdir(dir())).filter((n) => n.endsWith(".md"));
  const pins = await Promise.all(names.map(async (n) => {
    try {
      const text = await fs.readFile(`${dir()}/${n}`, "utf8");
      const m = HEAD.exec(text);
      return m ? { ...JSON.parse(m[1]), file: n } : null;
    } catch { return null; }
  }));
  return pins.filter(Boolean).sort((a, b) => b.created - a.created);
}

export async function readPin(id) {
  const text = await fs.readFile(`${dir()}/${id}.md`, "utf8");
  const m = HEAD.exec(text);
  return { meta: m ? JSON.parse(m[1]) : { id }, markdown: m ? text.slice(m[0].length) : text };
}

export async function removePin(id) {
  await fs.unlink(`${dir()}/${id}.md`);
  setShared(REV, Date.now());
}

export function ago(ms, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
