// The strategies, one per agent program (Strategy pattern): a new agent is one file in
// strategies/ and one line here. The reader takes the first whose `matches` has the terminal's
// `program.key` or `app`; none means no numbers from here. Claude Code isn't one: its numbers come
// from its status line wrapper (extras/claude-code/herdr-statusline.sh, claude.js).
// From Herdr Roundup (carstenlucke/herdr-roundup, Apache-2.0), its Claude strategy left out.

import codex from "./strategies/codex.js";
import pi from "./strategies/pi.js";
import opencode from "./strategies/opencode.js";

export const STRATEGIES = [codex, pi, opencode];

// A terminal of another machine (`vps/t7`) gets none: its agent's files are there, not here.
export function strategyFor(pane, list = STRATEGIES) {
  if (!pane?.terminal || pane.terminal.includes("/")) return null;
  const keys = [pane.program?.key, pane.app].filter((k) => typeof k === "string" && k);
  return list.find((s) => s.matches.some((m) => keys.includes(m))) ?? null;
}
