#!/bin/sh
# Switches the integrations that give Herdr of the Storm's hero cards and status bar the numbers of
# Codex, pi and opencode on and off. One of hots-status's files, so every install has it under the
# app's folder. Claude Code's numbers come from extras/claude-code/herdr-statusline.sh instead.
# From Herdr Roundup (github.com/carstenlucke/herdr-roundup at 98ec16a, Apache-2.0), modified: no
# Claude Code part, Herdr of the Storm's names and folders.
#
#   agent-integrations.sh install   <codex|pi|opencode>
#   agent-integrations.sh uninstall <codex|pi|opencode>
#   agent-integrations.sh status    [codex|pi|opencode]   one line per agent: "codex: on"
#   agent-integrations.sh where     [codex|pi|opencode]   the file install changes, per agent
#
# codex:  "thread-id" joins `tui.terminal_title` in ~/.codex/config.toml, last (the person's other
#         title items stay; without any, Codex's defaults stay too), so hots-status finds the
#         thread's rollout file from the terminal's title. Everything that shows the title shows
#         the id too. Codex started directly (`codex --no-daemon`, as Herdr starts it) is found
#         without it too, through the file it holds open (lsof).
# pi:     a link ~/.pi/agent/extensions/hots-context.js to
#         `<Herdr App home>/mods/hots-status/integrations/pi-context.js`, an extension that keeps
#         pi's own context numbers per terminal. pi loads every extension there on start. Without
#         it hots-status reads pi's footer on screen (a rounded percent).
# opencode: a link ~/.config/opencode/plugins/hots-context to the folder
#         `<Herdr App home>/mods/hots-status/integrations/opencode`, a TUI plugin (opencode 2) that
#         keeps the shown session's numbers per terminal. Without it opencode shows no numbers.
# The links follow the layout's files, so an update of the layout updates what pi and opencode
# load; no config file of theirs is edited, so there is nothing to back up.
#
# Each change edits the person's own agent config: run it only after they said yes. `install` is
# idempotent and keeps a backup of the file it changes; `uninstall` restores exactly what `install`
# changed and nothing else; `status` says per agent on, off or broken. Nothing else is touched.
# A config that is a symlink (dotfiles) stays one: its target is changed. A link that leads
# nowhere or in a circle is refused. Paths follow CODEX_HOME, PI_CODING_AGENT_DIR,
# OPENCODE_CONFIG_DIR, HERDR_APP_HOME and XDG_CONFIG_HOME when set.
set -eu

app=${HERDR_APP_HOME:-$HOME/.config/herdr-app}
state="${XDG_CONFIG_HOME:-$HOME/.config}/herdr-of-the-storm/integrations"
codex_config="${CODEX_HOME:-$HOME/.codex}/config.toml"
codex_prev="$state/codex.json"
pi_agent=${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}
case "$pi_agent" in "~") pi_agent=$HOME ;; "~/"*) pi_agent="$HOME/${pi_agent#"~/"}" ;; esac
pi_link="$pi_agent/extensions/hots-context.js"
pi_target="$app/mods/hots-status/integrations/pi-context.js"
opencode_link="${OPENCODE_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/opencode}/plugins/hots-context"
opencode_target="$app/mods/hots-status/integrations/opencode"
# Codex's own default when terminal_title is unset (DEFAULT_TERMINAL_TITLE_ITEMS, codex-rs 0.167),
# with "thread-id" last.
codex_items='["activity", "thread-name", "project-name", "thread-id"]'

# Every line out goes through printf: dash's echo turns a "\n" in the person's text (a status line
# command, a path) into a line break, and the menu reads one line per agent.
say() { printf '%s\n' "$*"; }
die() { say "$*" >&2; exit 1; }
# Stdin on one line: line breaks as spaces, none at the end (a previous status line of several lines).
oneline() { tr '\r\n' '  ' | sed 's/[[:space:]]*$//'; }
need_jq() { command -v jq >/dev/null 2>&1 || die "jq is needed (brew install jq)"; }
backup() { # file → a copy under $state/backup, named by the file and the time
  [ -f "$1" ] || return 0
  mkdir -p "$state/backup"
  cp -p "$1" "$state/backup/$(say "$1" | sed 's|^/||; s|/|_|g').$(date +%Y%m%d-%H%M%S)"
}
replace() { # tmp → file, atomically, keeping the file's mode (callers pass resolved paths: real())
  if [ -f "$2" ]; then
    # GNU's form first: macOS' stat refuses -c and prints nothing, while GNU's would take -f for
    # "file system" and print that block before failing on the format given as a file name.
    mode=$(stat -c %a "$2" 2>/dev/null) || mode=$(stat -f %Lp "$2" 2>/dev/null) || mode=
    case "$mode" in
      '' | *[!0-7]*) rm -f "$1"; die "the mode of $2 can't be read: not changed" ;;
    esac
    chmod "$mode" "$1" || { rm -f "$1"; die "the mode of $2 can't be kept: not changed"; }
  fi
  mv -f "$1" "$2"
}
# The file a path names once its symlinks are followed (relative ones against their folder, at
# most 40 hops). A path that isn't a link comes back as it is, existing or not; a link that leads
# nowhere or in a circle fails.
resolve() {
  p=$1 hops=0
  while [ -L "$p" ]; do
    hops=$((hops + 1))
    [ "$hops" -le 40 ] || return 1
    l=$(readlink "$p") || return 1
    case "$l" in /*) p=$l ;; *) p="$(dirname "$p")/$l" ;; esac
  done
  [ "$p" = "$1" ] || [ -e "$p" ] || return 1
  printf '%s\n' "$p"
}
# Points the variable named $1 at its config's real file, so temp files sit beside it and the
# link stays a link.
real() {
  eval "path=\$$1"
  if [ -L "$path" ]; then eval "${1}_linked=true"; else eval "${1}_linked=false"; fi
  resolved=$(resolve "$path") || die "$path is a symlink that leads nowhere or in a circle: not changed"
  eval "$1=\$resolved"
}
# A word for sh, in single quotes.
quote() { printf "'%s'" "$(printf '%s' "$1" | sed "s/'/'\\\\''/g")"; }

# --- Codex -------------------------------------------------------------------------------------

# Where terminal_title stands: "table <n>" (inside [tui], line n), "dotted <n>" (tui.terminal_title
# at the root), "tui <n>" (no key, [tui] header at line n), "dotted-tui" (no [tui] table, but
# tui.* dotted keys at the root), "inline <n>" (tui itself assigned at the root, line n: an inline
# table, refused), or "none". TOML lets each key be bare, "quoted" or 'quoted', with spaces around
# a dot and inside a header's brackets: a form missed here would get a second terminal_title from
# install, and Codex doesn't start with a key defined twice.
codex_where() {
  awk '
    # A file saved with CRLF: the line without its CR, or no header and no comment would match.
    { sub(/\r$/, "") }
    /^[ \t]*\[/ { root = 0; tui = ($0 ~ /^[ \t]*\[[ \t]*(tui|"tui"|\047tui\047)[ \t]*\][ \t]*(#.*)?$/); if (tui && !hdr) hdr = NR; next }
    BEGIN { root = 1 }
    # tui itself assigned at the top (an inline table `tui = { … }`, bare or quoted): not edited.
    root && /^[ \t]*(tui|"tui"|\047tui\047)[ \t]*=/ { print "inline " NR; found = 1; exit }
    root && /^[ \t]*(tui|"tui"|\047tui\047)[ \t]*\.[ \t]*(terminal_title|"terminal_title"|\047terminal_title\047)[ \t]*=/ { print "dotted " NR; found = 1; exit }
    root && /^[ \t]*(tui|"tui"|\047tui\047)[ \t]*\./ { dotted = 1 }
    tui && /^[ \t]*(terminal_title|"terminal_title"|\047terminal_title\047)[ \t]*=/ { print "table " NR; found = 1; exit }
    END { if (!found) { if (hdr) print "tui " hdr; else if (dotted) print "dotted-tui"; else print "none" } }
  ' "$codex_config"
}
line_at() { sed -n "${1}p" "$codex_config"; }
# Inserts after line n (0: at the top); or replaces line n with text (mode r).
edit_line() { # mode n text
  tmp="$codex_config.hots-tmp"
  # The text goes through the environment: awk's -v would turn its backslashes into escapes.
  HOTS_LINE_TEXT=$3 awk -v mode="$1" -v n="$2" '
    BEGIN { text = ENVIRON["HOTS_LINE_TEXT"] }
    mode == "a" && n == 0 && NR == 1 { print text }
    mode == "r" && NR == n { print text; next }
    { print }
    mode == "a" && NR == n && n > 0 { print text }
    END { if (mode == "a" && n == 0 && NR == 0) print text }
  ' "$codex_config" >"$tmp"
  replace "$tmp" "$codex_config"
}
# The first line that is exactly `text`, or nothing.
find_line() { HOTS_LINE_TEXT=$1 awk 'BEGIN { text = ENVIRON["HOTS_LINE_TEXT"] } $0 == text { print NR; exit }' "$codex_config"; }
# One title line's array, read with its strings and comments in mind (TOML: "…" with escapes,
# '…' without, # to the end of the line outside a string). Its own `]` must come on that line,
# before any comment, else the array spans several lines: exit 2. mode "has": exit 0 when the
# array holds the thread id (or the session id); "last": when it is the last item; "add": prints
# the line with "thread-id" added last.
title_array() { # mode line
  printf '%s\n' "$2" | awk -v mode="$1" '
    function scan(   k, c, q) {
      i = index($0, "["); j = 0; q = ""
      if (!i) return 0
      for (k = i + 1; k <= length($0); k++) {
        c = substr($0, k, 1)
        if (q != "") { if (c == "\\" && q == "\"") k++; else if (c == q) q = ""; continue }
        if (c == "\"" || c == "\047") { q = c; continue }
        if (c == "#") return 0
        if (c == "]") { j = k; return 1 }
      }
      return 0
    }
    {
      if (!scan()) exit 2
      body = substr($0, i + 1, j - i - 1); sub(/[ \t]*,?[ \t]*$/, "", body)
      id = "[\"\047](thread|session)-id[\"\047]"
      if (mode == "has") exit (body ~ ("(^|[[ \t,])" id "([ \t,]|$)") ? 0 : 1)
      if (mode == "last") exit (body ~ ("(^|[ \t,])" id "$") ? 0 : 1)
      print substr($0, 1, i) body (body ~ /[^ \t]/ ? ", " : "") "\"thread-id\"" substr($0, j)
    }'
}
id_last() { title_array last "$1"; }
# Whether Herdr of the Storm's line is still in the config, as install wrote it.
codex_ours() { [ -f "$codex_prev" ] && [ -f "$codex_config" ] && [ -n "$(find_line "$(jq -r .to "$codex_prev")")" ]; }
not_last='thread id not last: run uninstall, then install, to move it'

codex_install() {
  need_jq
  real codex_config
  mkdir -p "$state" "$(dirname "$codex_config")"
  existed=true
  [ -f "$codex_config" ] || { existed=false; : >"$codex_config"; }
  set -- $(codex_where)
  case "$1" in
    inline) die "codex: tui in $codex_config is an inline table: add \"thread-id\" to its terminal_title by hand" ;;
    table | dotted)
      line=$(line_at "$2")
      rc=0; title_array has "$line" || rc=$?
      [ "$rc" = 2 ] && die "codex: terminal_title in $codex_config spans several lines: add \"thread-id\" to it by hand"
      if [ "$rc" = 0 ]; then
        # An install before the id went last (0.11.0 before release) put it after "activity".
        if codex_ours && ! id_last "$line"; then say "codex: already on ($not_last)"
        else say "codex: already on (terminal_title has the thread id)"; fi
        return 0
      fi
      # "thread-id" last: before the array's own `]`, not one in a string or a trailing comment.
      new=$(title_array add "$line")
      backup "$codex_config"
      jq -n --arg from "$line" --arg to "$new" --argjson existed "$existed" '{mode: "replace", from: $from, to: $to, existed: $existed}' >"$codex_prev"
      edit_line r "$2" "$new"
      ;;
    tui)
      new="terminal_title = $codex_items"
      backup "$codex_config"
      jq -n --arg to "$new" --argjson existed "$existed" '{mode: "insert", to: $to, existed: $existed}' >"$codex_prev"
      edit_line a "$2" "$new"
      ;;
    dotted-tui | none)
      # Without a [tui] table a dotted key at the top is valid either way.
      new="tui.terminal_title = $codex_items"
      backup "$codex_config"
      jq -n --arg to "$new" --argjson existed "$existed" '{mode: "insert", to: $to, existed: $existed}' >"$codex_prev"
      edit_line a 0 "$new"
      ;;
  esac
  say "codex: on (new Codex sessions show the thread id in their title)"
}

codex_uninstall() {
  need_jq
  real codex_config
  if [ ! -f "$codex_prev" ]; then say "codex: already off"; return 0; fi
  to=$(jq -r .to "$codex_prev")
  n=$( [ -f "$codex_config" ] && find_line "$to" || true)
  [ -n "$n" ] || die "codex: the line Herdr of the Storm wrote is no longer in $codex_config ($to): left as it is"
  backup "$codex_config"
  if [ "$(jq -r .mode "$codex_prev")" = replace ]; then
    edit_line r "$n" "$(jq -r .from "$codex_prev")"
  else
    tmp="$codex_config.hots-tmp"
    awk -v n="$n" 'NR != n' "$codex_config" >"$tmp"
    replace "$tmp" "$codex_config"
  fi
  # A file install made for the line alone goes again, unless reached through a link.
  # (`.existed`, not `.existed // true`: jq's // takes false for missing.)
  if [ "$(jq -r .existed "$codex_prev")" = false ] && [ "$codex_config_linked" = false ] && [ ! -s "$codex_config" ]; then rm -f "$codex_config"; fi
  rm -f "$codex_prev"
  say "codex: off"
}

codex_file() { say "codex: $codex_config"; }

codex_status() {
  if ! command -v jq >/dev/null 2>&1; then say "codex: unknown (jq is needed)"; return 0; fi
  if [ -f "$codex_prev" ]; then
    to=$(jq -r .to "$codex_prev")
    if codex_ours; then if id_last "$to"; then say "codex: on"; else say "codex: on ($not_last)"; fi
    else say "codex: broken (terminal_title was changed since install: $codex_config)"; fi
  elif [ -f "$codex_config" ]; then
    set -- $(codex_where)
    case "$1" in
      inline) say "codex: unknown (inline tui table; inspect by hand)"; return 0 ;;
      table | dotted)
        # The id there without Herdr of the Storm's record: the person's own, which uninstall leaves alone (the
        # menu's row says so). An array over several lines can't be read here: neither on nor off.
        rc=0; title_array has "$(line_at "$2")" || rc=$?
        [ "$rc" = 0 ] && { say "codex: on (set by hand)"; return 0; }
        [ "$rc" = 2 ] && { say "codex: unknown (terminal_title spans several lines in $codex_config: inspect by hand)"; return 0; } ;;
    esac
    say "codex: off"
  else say "codex: off"; fi
}

# --- pi and opencode: a link to the layout's file ----------------------------------------------

# What stands at the link's place: "ours" (a link to the target, or to the same file of another
# Herdr App home: an older install), "missing", or "other" (anything else, the person's own).
link_form() { # link suffix
  if [ -L "$1" ]; then
    case "$(readlink "$1")" in */mods/hots-status/integrations/"$2") echo ours ;; *) echo other ;; esac
  elif [ -e "$1" ]; then echo other
  else echo missing; fi
}
link_install() { # agent link target suffix
  [ -e "$3" ] || die "$1: $3 is missing: install the layout first (scripts/sync.sh)"
  case "$(link_form "$2" "$4")" in
    ours)
      if [ "$(readlink "$2")" = "$3" ]; then say "$1: already on"; return 0; fi
      rm -f "$2" ;; # an older install's link: pointed here again
    other) die "$1: $2 is there and isn't Herdr of the Storm's: not changed" ;;
  esac
  mkdir -p "$(dirname "$2")"
  ln -s "$3" "$2"
  say "$1: on (new $1 sessions keep their context for the hero cards: $2)"
}
link_uninstall() { # agent link suffix
  case "$(link_form "$2" "$3")" in
    ours) rm -f "$2"; say "$1: off" ;;
    missing) say "$1: already off" ;;
    other) die "$1: $2 isn't Herdr of the Storm's: left as it is" ;;
  esac
}
link_status() { # agent link target suffix
  case "$(link_form "$2" "$4")" in
    ours)
      if [ ! -e "$2" ]; then say "$1: broken ($(readlink "$2") is missing: run scripts/sync.sh, or install $1 again)"
      elif [ "$(readlink "$2")" != "$3" ]; then say "$1: on (an older install: run install $1 again, so it follows this layout)"
      else say "$1: on"; fi ;;
    missing) say "$1: off" ;;
    other) say "$1: unknown ($2 is there and isn't Herdr of the Storm's)" ;;
  esac
}
pi_install() { link_install pi "$pi_link" "$pi_target" pi-context.js; }
pi_uninstall() { link_uninstall pi "$pi_link" pi-context.js; }
pi_status() { link_status pi "$pi_link" "$pi_target" pi-context.js; }
pi_file() { say "pi: $pi_link"; }
opencode_install() { link_install opencode "$opencode_link" "$opencode_target" opencode; }
opencode_uninstall() { link_uninstall opencode "$opencode_link" opencode; }
opencode_status() { link_status opencode "$opencode_link" "$opencode_target" opencode; }
opencode_file() { say "opencode: $opencode_link"; }

# -------------------------------------------------------------------------------------------------

usage() { die "usage: $0 install|uninstall <codex|pi|opencode>, or $0 status|where [codex|pi|opencode]"; }
[ $# -ge 1 ] || usage
action=$1
agent=${2:-}
case "$action" in
  status | where)
    fn=$action; [ "$action" = where ] && fn=file
    case "$agent" in "") codex_$fn; pi_$fn; opencode_$fn ;; codex | pi | opencode) "${agent}_$fn" ;; *) usage ;; esac ;;
  install | uninstall)
    case "$agent" in codex | pi | opencode) "${agent}_${action}" ;; *) usage ;; esac ;;
  *) usage ;;
esac
