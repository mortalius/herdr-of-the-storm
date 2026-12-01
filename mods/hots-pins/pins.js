// Pinned agent answers: one Markdown file each in <appHome>/pins/, the answer as Claude Code wrote it,
// taken from the session's transcript on the terminal's machine.
import * as fs from "fs/promises";
import { exec, appHome, agents, setShared } from "herdr";

export const REV = "hots-pins.rev";
const HEAD = /^<!-- herdr-pin (\{.*\}) -->\n/;
const dir = () => `${appHome()}/pins`;

// Prints the session's last turns as JSON: {session_id, cwd, turns: [{prompt, ts, blocks, final}]}.
// A turn runs from one prompt to the next; `blocks` are its text replies in order, `final` the first one
// after its last tool call (the answer, the earlier ones being the agent's notes between tools).
// The snapshot comes from extras/claude-code/herdr-statusline.sh.
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh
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

// A terminal's Claude session, newest turn last, read on the terminal's machine (`box/t13` runs on the machine `box`,
// `t13` here). Needs python3 there and the status line wrapper of extras/claude-code.
export async function sessionTurns(address, count = 40) {
  const [machine, term] = address.includes("/") ? address.split("/") : [null, address];
  const r = await exec("python3", ["-c", TURNS, term, String(count)], { ...(machine ? { on: machine } : {}), timeout: 20000 }).catch((e) => ({ stdout: "", stderr: String(e) }));
  let out;
  try { out = JSON.parse(r.stdout); } catch { return { error: `Could not read the session: ${(r.stderr || r.stdout).slice(0, 200)}` }; }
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
