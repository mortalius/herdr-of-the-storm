# Source it from ~/.bashrc: `[ -f ~/.claude/herdr-resume.sh ] && . ~/.claude/herdr-resume.sh`. In Herdr terminals (HC_TERMINAL_ID set). Brings back the Claude Code session a terminal
# was running when herdr-core lost it (WSL or PC restart, `hc server stop`, a crash): core then starts a plain
# shell at the same address in the last folder and never reruns the program. Closing or restarting the Herdr app
# and `hc server restart` keep programs running, so nothing happens then.
#
# Recovered shell: the terminal's root process (`hc get` pid) while the terminal itself is older than the shell.
# Claude was running at the loss: its status line snapshot (herdr-statusline.sh, rewritten every
# refreshInterval while Claude runs) is newer than this terminal's last shell prompt, stamped below.
# #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh (snapshot path, its fields and its cleanup age)

[[ $HC_TERMINAL_ID =~ ^[A-Za-z0-9_-]+$ ]] || return 0

__herdr_resume_cache="${XDG_CACHE_HOME:-$HOME/.cache}"

__herdr_resume_stamp() {
  mkdir -p "$__herdr_resume_cache/herdr-resume" 2>/dev/null &&
    printf '%s\n' "$EPOCHSECONDS" >"$__herdr_resume_cache/herdr-resume/$HC_TERMINAL_ID"
}

__herdr_resume_check() {
  local snap="$__herdr_resume_cache/herdr-statusline/$HC_TERMINAL_ID" info pid created at last sid dir transcript
  [[ -f $snap ]] && command -v jq >/dev/null || return 0
  info=$(hc get "$HC_TERMINAL_ID" --json 2>/dev/null) || return 0
  read -r pid created < <(jq -r '"\(.pid) \(.created_ms)"' <<<"$info")
  # A nested shell, or a new terminal (one that took over an old address).
  [[ $pid == "$$" && $created =~ ^[0-9]+$ ]] && ((created / 1000 < EPOCHSECONDS - 10)) || return 0
  read -r at sid dir transcript < <(jq -r '[.at, .input.session_id // "-", .input.workspace.project_dir // .input.cwd // "-", .input.transcript_path // "-"] | @tsv' "$snap")
  last=$(cat "$__herdr_resume_cache/herdr-resume/$HC_TERMINAL_ID" 2>/dev/null)
  # The margin: the snapshot is written asynchronously, its last write can land just after Claude exits.
  [[ $at =~ ^[0-9]+$ ]] && ((at * 1000 > created)) && ((at > ${last:-0} + 2)) || return 0

  [[ -d $dir ]] && cd "$dir"
  local cmd=(claude)
  # A session with no messages yet has no transcript and cannot be resumed.
  [[ $sid != - && -f $transcript ]] && cmd=(claude --resume "$sid")
  printf '\e[2mherdr: this terminal was lost with Claude Code running; %s\e[0m\n' "${cmd[*]}"
  history -s "${cmd[*]}"
  "${cmd[@]}"
}

# Once, at the first prompt: by then ~/.bashrc has set PATH and job control is on.
__herdr_resume() {
  if [[ -n $__herdr_resume_pending ]]; then
    unset __herdr_resume_pending
    __herdr_resume_check
  fi
  __herdr_resume_stamp
}

__herdr_resume_pending=1
[[ $PROMPT_COMMAND == *__herdr_resume* ]] || PROMPT_COMMAND="__herdr_resume${PROMPT_COMMAND:+$'\n'$PROMPT_COMMAND}"
