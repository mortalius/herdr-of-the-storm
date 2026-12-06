#!/bin/bash
# Claude Code status line wrapper for Herdr of the Storm. Inside a Herdr terminal it keeps one snapshot per
# terminal, ~/.cache/herdr-statusline/<HC_TERMINAL_ID>: one JSON line {term, at, out (your status line without
# colors), input (the session fields Claude Code passed in)}. The status bar (hots-status), the hero cards and
# the pins (hots-pins) read it on the terminal's machine.
#
# statusLine.command in ~/.claude/settings.json, with "refreshInterval": 5:
#   ~/.claude/herdr-statusline.sh                          no status line of your own
#   ~/.claude/herdr-statusline.sh /path/to/statusline.sh   yours, shown as it is
#
# #agent-guidance: always update in sync with mods/hots-status/claude.js (fields read: out, input.model, input.context_window, input.rate_limits, input.cost)
# #agent-guidance: always update in sync with mods/hots-pins/pins.js (TURNS reads input.session_id and input.transcript_path)
# #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.ps1 (the same wrapper for Windows without WSL)
# #agent-guidance: always update in sync with extras/claude-code/herdr-resume.sh (reads at, session_id, workspace.project_dir, transcript_path; relies on the cleanup age)
#
# Your status line is exec'd, never run in $(...): a script that finds Claude's process by walking up its
# parents would see this wrapper as a new process on every refresh.

in=$(cat)
dir="${XDG_CACHE_HOME:-$HOME/.cache}/herdr-statusline"

run() {
  if (($#)); then exec "$@" <<<"$in"; else exit 0; fi
}

# Outside Herdr there is no terminal id and nothing to keep.
if ! [[ $HC_TERMINAL_ID =~ ^[A-Za-z0-9_-]+$ ]] || ! command -v jq >/dev/null || ! mkdir -p "$dir"; then
  run "$@"
fi

snapshot() {
  # $BASHPID is bash 4 (macOS has 3.2): the subshell's pid from sh, unique per refresh.
  local out tmp="$dir/.$HC_TERMINAL_ID.$(sh -c 'echo $PPID').$RANDOM"
  out=$(cat)
  printf '%s\n' "$out"
  # Write-then-rename: a reader never sees a half-written file.
  if jq -c -n --arg term "$HC_TERMINAL_ID" --argjson at "$(date +%s)" \
    --arg out "$(sed $'s/\e\\[[0-9;]*m//g' <<<"$out")" --argjson input "$in" \
    '{term: $term, at: $at, out: $out,
      input: ($input | {session_id, transcript_path, model, workspace, cwd, cost, context_window, rate_limits})}' >"$tmp" 2>/dev/null; then
    mv -f "$tmp" "$dir/$HC_TERMINAL_ID"
  else
    rm -f "$tmp"
  fi
  # Ended terminals leave their snapshot behind. Two weeks: herdr-resume.sh resumes a lost terminal's session from it.
  find "$dir" -maxdepth 1 -type f -mmin +20160 -delete 2>/dev/null
}

if (($#)); then
  exec "$@" <<<"$in" > >(snapshot)
else
  snapshot </dev/null
fi
