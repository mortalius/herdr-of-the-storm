// Reads the Claude Code snapshots extras/claude-code/herdr-statusline.sh keeps per Herdr terminal and turns them
// into what the status bar shows. Snapshot: {term, at, out, input}, `input` being the
// session JSON Claude Code passes to its status line, `out` the rendered status line without colors.
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh
// #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.ps1 (Windows without WSL: the snapshot path readWindows reads)
import { exec, spaces, terminals, home, window, settings, readTextFile } from "herdr";

const READ = 'cat "${XDG_CACHE_HOME:-$HOME/.cache}"/herdr-statusline/t* 2>/dev/null; exit 0';

// This computer on Windows without WSL: no sh (and `bash` there is WSL's launcher). herdr-statusline.ps1 writes
// %USERPROFILE%\.cache\herdr-statusline\<terminal>; each terminal of this computer's is read with readTextFile
// (fs may read only under the app home there).
const nativeWindows = (on) => !on && window()?.platform === "windows" && !settings()?.wsl;

async function readWindows() {
  const dir = `${home().split("\\").join("/")}/.cache/herdr-statusline`;
  const ids = terminals().map((t) => t.address).filter((a) => /^[A-Za-z0-9_-]+$/.test(a ?? ""));
  const texts = await Promise.all(ids.map((id) => readTextFile(`${dir}/${id}`).catch(() => null)));
  return texts.filter(Boolean).join("\n");
}

// One `cat` per machine that has spaces, this computer (null) included; a Windows machine without sh finds none.
export async function readAll() {
  const machines = [...new Set(spaces().map((s) => s.machine ?? null))];
  const found = {};
  await Promise.all(machines.map(async (on) => {
    try {
      const text = nativeWindows(on) ? await readWindows() : (await exec("sh", ["-c", READ], { ...(on ? { on } : {}), timeout: 5000 })).stdout;
      for (const line of text.split("\n")) {
        let s;
        try { s = JSON.parse(line); } catch { continue; }
        if (s?.term) found[on ? `${on}/${s.term}` : s.term] = { ...s, machine: on };
      }
    } catch {}
  }));
  return found;
}

// Account limits: every session reports its own last answer, so within one reset window the highest
// share is the newest.
export function limits(snaps) {
  const pick = (key) => {
    let best = null;
    for (const s of Object.values(snaps)) {
      const w = s.input?.rate_limits?.[key];
      if (w?.used_percentage == null) continue;
      if (!best || w.resets_at > best.resets_at || (w.resets_at === best.resets_at && w.used_percentage > best.used_percentage))
        best = { used_percentage: w.used_percentage, resets_at: w.resets_at, at: s.at };
    }
    return best;
  };
  return { five: pick("five_hour"), week: pick("seven_day") };
}

// The session's numbers: the context from Claude Code, the totals as the status line counted them.
export function session(s) {
  const cw = s.input?.context_window ?? {}, u = cw.current_usage ?? {};
  const used = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  const first = (s.out ?? "").split("\n")[0].split(" │ ");
  const io = /↑(\S+) ↓(\S+)/.exec(s.out ?? "");
  return {
    repo: first[0] ?? "",
    branch: first[1] && !first[1].startsWith("↑") ? first[1] : "",
    model: s.input?.model?.display_name ?? "",
    used, size: cw.context_window_size ?? 0,
    tokensIn: io?.[1] ?? "", tokensOut: io?.[2] ?? "",
    cacheHit: /cache hit (\d+)%/.exec(s.out ?? "")?.[1] ?? "",
    // The status line's own figure when it prints one, else Claude Code's.
    cost: /\$[\d.]+/.exec((s.out ?? "").split("\n")[0])?.[0] ??
      (s.input?.cost?.total_cost_usd != null ? `$${s.input.cost.total_cost_usd.toFixed(2)}` : ""),
  };
}

export function human(n) {
  if (n >= 1e6) return `${+(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`;
  return String(n);
}

export function left(epoch, now = Date.now() / 1000) {
  const s = Math.max(0, Math.round(epoch - now));
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 60)}m`;
}

export function ago(epoch, now = Date.now() / 1000) {
  const s = Math.max(0, Math.round(now - epoch));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`;
}

// The status line's thresholds: limits by share, context by absolute size (35% of 1M is already heavy).
export const limitColor = (pct, t) => (pct >= 80 ? t.ansi1 : pct >= 50 ? t.ansi3 : t.ansi2);
export const ctxColor = (used, t) => (used > 500000 ? t.ansi1 : used > 350000 ? t.ansi3 : t.ansi2);
