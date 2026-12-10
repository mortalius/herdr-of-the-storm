// What a tool call shows: its kind (a color), a short name, a title and a detail line, taken from its input.

// The hero cards' blue and gold (hots-sidebar's hero-card.js), GitHub-like green and violet, a teal for MCP.
export const KIND_COLORS = { run: "#e5a55d", read: "#4f9dff", edit: "#3fb950", web: "#a371f7", agent: "#d4ad5c", mcp: "#39c5cf" };

const KINDS = {
  Bash: "run", BashOutput: "run", KillShell: "run", PowerShell: "run", Monitor: "run",
  Read: "read", Grep: "read", Glob: "read", LS: "read", NotebookRead: "read", LSP: "read",
  Edit: "edit", MultiEdit: "edit", Write: "edit", NotebookEdit: "edit",
  WebFetch: "web", WebSearch: "web",
  Agent: "agent", Task: "agent", Skill: "agent", Workflow: "agent", SendMessage: "agent",
};

export const kindOf = (name) => KINDS[name] ?? (name.startsWith("mcp__") ? "mcp" : "other");

// mcp__<server>__<tool>: the tool, and the server without its plugin_<plugin>_ or claude_ai_ prefix.
export function shortName(name) {
  if (!name.startsWith("mcp__")) return { name, server: null };
  const [, server = "", ...rest] = name.split("__");
  return { name: rest.join("__") || server, server: server.replace(/^plugin_[^_]+_/, "").replace(/^claude_ai_/, "") };
}

const base = (p) => String(p ?? "").replace(/[\\/]+$/, "").split(/[\\/]/).pop() || String(p ?? "");
const dir = (p) => { const s = String(p ?? ""), i = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\")); return i > 0 ? s.slice(0, i) : ""; };
const line = (s) => String(s ?? "").split("\n").find((l) => l.trim())?.trim() ?? "";
const lines = (s) => (s ? String(s).split("\n").length : 0);
// An unknown tool's title: its first text, the keys below first; a short one gets the next short text after it
// (kubectl_get: "infra-dev · nodes").
const TITLE_KEYS = ["title", "description", "libraryName", "libraryId", "query", "url", "name", "file_path", "path", "pattern", "command", "prompt", "code"];
const firstString = (input) => {
  const text = (v) => typeof v === "string" && v.trim() && !v.includes("\n");
  const keys = Object.keys(input ?? {}), ordered = [...TITLE_KEYS.filter((k) => keys.includes(k)), ...keys.filter((k) => !TITLE_KEYS.includes(k))];
  const values = ordered.map((k) => input[k]).filter(text).map((v) => v.trim());
  const first = values[0] ?? line(Object.values(input ?? {}).find((v) => typeof v === "string") ?? "");
  const next = values.slice(1).find((v) => v.length <= 40);
  return first.length <= 24 && next ? `${first} · ${next}` : first;
};
const host = (url) => { try { return new URL(url).host; } catch { return url; } };

// {title, detail}: the title in the row's first line beside the name, the detail under it in the terminal's font.
export function describe(name, input) {
  const i = input ?? {};
  switch (name) {
    case "Bash": case "PowerShell":
      return i.description ? { title: i.description, detail: line(i.command) } : { title: line(i.command), detail: "" };
    case "BashOutput": case "KillShell": return { title: i.bash_id ?? i.shell_id ?? "", detail: "" };
    case "Monitor": return { title: i.description ?? line(i.command), detail: line(i.command) };
    case "Read": {
      const range = i.offset || i.limit ? ` · lines ${i.offset ?? 1}${i.limit ? `–${(i.offset ?? 1) + i.limit - 1}` : "+"}` : i.pages ? ` · pages ${i.pages}` : "";
      return { title: base(i.file_path) + range, detail: dir(i.file_path) };
    }
    case "Write": return { title: base(i.file_path), detail: `${dir(i.file_path)} · ${lines(i.content)} lines` };
    case "Edit": {
      const n = `−${lines(i.old_string)} +${lines(i.new_string)}${i.replace_all ? " · all" : ""}`;
      return { title: `${base(i.file_path)}  ${n}`, detail: dir(i.file_path) };
    }
    case "MultiEdit": return { title: `${base(i.file_path)}  ${i.edits?.length ?? 0} edits`, detail: dir(i.file_path) };
    case "NotebookEdit": return { title: base(i.notebook_path), detail: i.edit_mode ?? "" };
    case "Grep": return { title: i.pattern ?? "", detail: [i.path, i.glob, i.type, i.output_mode].filter(Boolean).join(" · ") };
    case "Glob": return { title: i.pattern ?? "", detail: i.path ?? "" };
    case "WebFetch": return { title: host(i.url), detail: i.url ?? "" };
    case "WebSearch": return { title: i.query ?? "", detail: "" };
    case "Agent": case "Task": return { title: i.description ?? line(i.prompt), detail: [i.subagent_type, i.model].filter(Boolean).join(" · ") };
    case "Skill": return { title: i.skill ?? "", detail: line(i.args) };
    case "ToolSearch": {
      const q = String(i.query ?? "");
      return q.startsWith("select:") ? { title: q.slice(7).split(",").map((n) => shortName(n.trim()).name).join(", "), detail: "load" } : { title: q, detail: "search" };
    }
    case "TodoWrite": return { title: `${i.todos?.length ?? 0} todos`, detail: line(i.todos?.find((t) => t.status === "in_progress")?.content) };
    case "AskUserQuestion": return { title: line(i.questions?.[0]?.question), detail: "" };
    case "ScheduleWakeup": return { title: i.reason ?? "", detail: i.delaySeconds ? `${i.delaySeconds}s` : "" };
  }
  return { title: line(firstString(i)), detail: shortName(name).server ?? "" };
}

// 0.4s, 12s, 2m 03s, 1h 05m.
export function duration(ms) {
  if (!(ms >= 0)) return "";
  if (ms < 10000) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, "0")}m`;
}

export function clock(ts) {
  const d = new Date(ts);
  return isNaN(d) ? "" : d.toTimeString().slice(0, 8);
}
