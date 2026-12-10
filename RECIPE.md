# Herdr of the Storm

Command a squad of coding agents like a Heroes of the Storm team: a Herdr App layout. Every terminal in the
left sidebar is a hero card: a random hero's portrait, the hero's name in gold, the agent's model, its context
use and cost, and a status chip with a soft light running along the card's edges. A right sidebar holds pinned
Claude answers, one free-text note per space, the space's merge requests and the focused session's tool calls. The status bar carries the Claude Code account limits and the
focused session's numbers, and the mouse's side buttons jump back and forth between the terminals you used.

![Herdr of the Storm](preview.png)

## What you see

Left to right:

- **Left sidebar**, 268px (min 40, max 480), the theme's chrome color:
  - **Brand** row, 46px: a gold hexagon logo with a blue lightning bolt, "Herdr of the Storm", search and
    sidebar-toggle buttons. Dragging it moves the window.
  - **Spaces** list (`hots-sidebar`, view `lists`): tabs **Spaces** / **Agents**; machines as groups
    ("This computer", then each connected machine) with + and a status dot; under each space its terminals as
    a tree of hero cards. A space row: its initial in a colored square and its name.
  - **Footer**, 69px: Settings and Add machine.
- **Work area**:
  - **Tab bar**, 42px: the space's tabs (program icon, name, status spinner or dot, × on the active one);
    a split **+** button (left half: new Claude Code tab; chevron: Claude Code or Terminal); **Files**,
    **Changes**, **Pins**, **Notes**, **MRs**, **Tools** buttons; the **Focus mode** button (four corners); window buttons on
    Windows and Linux.
  - **Panes** of the shown tab: radius 10, gap 8, 1px border, the accent color when focused, a 30px header
    (program icon, pane name, terminal id, folder, agent status; on hover rename, split, zoom, close).
  - **Files / Changes** panel, 368px (min 280, max 900), hidden until its button is clicked.
  - **Right sidebar**, 300px (min 220): a stack of **Pins**, **Notes**, **MRs** and **Tools**, chosen by the tab bar's buttons.
  - **Status bar**, 28px: the focused terminal's machine and branch, the number of agents, then for Claude Code:
    the 5-hour and weekly limits (bar, percent, time to reset), the model, the context (bar, percent,
    `244k/1M`), tokens in and out, cache hit and cost; for a Codex, pi or opencode terminal: its program's icon,
    Codex's plan limits (`5h`, `wk`, same look), the model and the context. Right: `Ctrl+Shift+P commands`.

**Hero card** (one per terminal, 2px vertical margin, radius 8): a 44px portrait (41px image, radius 6,
1.5px border, a 10px status dot at its corner) with the hero's name under it in gold `#d4ad5c`, bold, 8.5px,
then three lines:

1. the terminal's name (the agent's session title, e.g. `api-refactor`), and at the right the status chip
   (`WORKING` / `NEEDS YOU` / `DONE` / `IDLE`): a 20px plate, 10.5px bold, a gradient of the status color under
   a bright frame with a highlight on its top edge, and a glyph: a spinner when working, a pulsing dot (the plate
   glowing with it) when it needs you, a check when done, a hollow ring when idle;
2. the model (`Opus 5.5`) dim, 11px;
3. `7m • $33.08 • 244k/1M` (last activity, cost, tokens, small round dots between), 11px, and at the right edge
   the context percent, bold, 12px: yellow from 35%, red and pulsing from 50%. A terminal without a Claude session shows the
   time and its program instead.

A gradient from the portrait's side fills the card in the status color (gold when there is none).

## How it behaves

- **Agent status** on a card: working is blue `#4f9dff`, a light sweeps the top and bottom edges in opposite
  directions every 4.2 s, the dot pulses every 1.4 s; blocked (**NEEDS YOU**) is the theme's blocked color
  (red), sweeping every 1.8 s, the dot pulsing every 0.7 s; done is gold `#d4ad5c`, a slow 7 s sweep, a steady
  dot; idle has a grey chip, no light and no dot. In the tab bar a working tab shows a spinner, blocked or done a dot.
- **The focused card** is lit: a bright 2px violet frame, violet light across the whole card that slowly
  breathes, an inner rim with a highlight on top, a violet portrait frame. Hovering
  another card shows a faint violet frame. Clicking a card focuses its terminal.
- **Heroes**: a terminal gets a random hero the first time it shows and keeps it (by its address, in the
  sidebar mod's localStorage): through restarts and a resumed session. Live terminals don't share a hero
  while free heroes remain (92 heroes).
- **Right-click a card**: **MVP this tab** (the card turns gold: a bright 2px frame, bright gold light across it with a sheen crossing it, an
  `MVP` badge on the portrait, thicker edge sweeps, never dimmed; **Remove MVP** undoes it), **Pin answer**,
  **Sticky note…**, **Reroll hero** (another random hero for that terminal); while Claude Code runs in the terminal,
  a line, the heading **Claude Code** and **Fork session** (see below); a line; **Rename** (the pane's name,
  shown on the card instead of the terminal's title), **Close** (the pane, as its header's × does; a lone pane takes its tab).
- **Sticky notes**: **Sticky note…** offers ready notes (RESEARCH, REVIEW, WAIT, TODO, IDEA, BUG, PROD, each its
  own color) or your own text up to 14 characters in one of seven colors. The note is slapped over the card's
  left side at a random tilt (3° to 9° either way): cartoon paper with a dark outline, a folded corner, a strip
  of tape and a shadow, the text in Ink Free (Segoe Print or Comic Sans where it is missing). A new note drops
  into place with a spring. One note per card; **Remove note** takes it off. The SVGs are written to
  `<home>/data/hots-sidebar/notes/`.
- **Fork session** (a Claude Code card's menu): a new tab in the card's space runs
  `claude --resume <session> --fork-session` in the folder the session started in: a second, independent session
  with the conversation so far and its own session id; the original goes on untouched. Offered only while the
  terminal runs Claude Code and its status line snapshot has a session (after the first answer).
- **Right-click a space**: its menu starts with **New Terminal** and **New Claude Code** (a new tab in that
  space, in its folder), then Herdr's own items.
- **Pins**: right-click a Claude Code terminal → **Pin answer**. With text selected, the answer holding it is
  pinned at once; otherwise a dialog lists the session's last 40 answers (↑/↓, Enter). The Pins tab lists them
  newest first as cards (raised, framed, a gold bar on the left; title, `session · space · age`, × on hover
  removes the pin and closes its tab); a click opens a window with the answer as
  Markdown, its prompt, **Copy**, **Go to session** and **Open in a tab**: the pin becomes a tab of the space in
  front, with a pin icon in the tab bar and, under its space in the left sidebar, a card among the hero cards
  (gold bar and pin, the title, "Pinned answer"; lit violet like a focused hero card when shown; × on hover
  closes the tab, a right click offers **Close tab** and **Remove pin**);
  clicking the pin in the list again brings that tab to the front. **Aa** picks the pin view's font (any
  installed one, or Herdr's) and size, remembered for every pin; by default Segoe UI 13 where it is installed
  (Windows), else Herdr's own font.
- **Notes**: one free-text note per space, shared by every tab, terminal and agent in it. The Notes tab shows
  the shown space's note and its name; it saves a second after typing stops, on blur and on a switch.
  Escape gives the keyboard back to the terminal.
- **MRs**: the GitLab merge requests of the shown space. A link `https://<host>/<group>/<project>/-/merge_requests/<n>`
  that you or Claude write in a Claude Code session of one of the space's terminals (prompts and answers; not tool
  calls or their output, so a tool listing fifty MRs does not flood it; not documentation hosts like
  `gitlab.example.com`) adds a card: the title, `group/project!n` with the portrait of the hero whose terminal it
  came from (19px), and chips (19px, 10.8px bold); title 13.6px, card padding 9px: the state (`OPEN` green, `DRAFT` grey, `MERGED` violet, `CLOSED`), approvals (`✓ 2/2` green
  when enough, `1/2` gold, the approvers' names on hover), the pipeline (`passed`, `running`, `failed`…) and
  mergeability (`ready`, or the blocker: `conflicts`, `rebase`, `threads`, `needs approval`, `pipeline`…). A bar on
  the card's left gives the overall color: red when someone must act (a failed pipeline, conflicts), gold while
  waiting, green when ready. Open MRs come first, those needing action on top; merged and closed ones last, dimmed.
  An open MR that GitLab lets the token's owner approve, not approved by them yet, has a yellow **✓ Approve** button
  (filled `#f5c542`, dark text, 24px) on a row of its own under the chips: `POST …/approve`, a toast with the result (or GitLab's reason: the token needs the `api` scope,
  a project may forbid approving one's own MR), then the card is read again.
  Click: the MR in the default browser (`explorer.exe` from WSL). Right-click: **Open in browser**, **Copy link**,
  **Go to session**, **Approve** or **Revoke approval** (`…/unapprove`) when they apply, **Refresh**, **Remove**; × on hover removes it too, and a removed MR does not come back.
  An MR whose session is gone (its terminal closed, Claude Code quit there, or another session started in it) is
  kept but goes down to **From closed sessions · N**, a subsection under a line that shows only when there is one,
  its cards a little dimmed; its **Clear all** removes them all (as × does), × still removes one. Named again in a
  running session, an MR comes back up. The header's ↻ reads everything again. Only while the tab is on screen: the
  transcripts are read every 15 s (from where the last read stopped), the open MRs of running sessions from GitLab
  every minute (option **MRs refresh** in Settings → Look: 30 s, 1, 2 or 5 minutes); merged and closed ones, and
  those from closed sessions, when the tab comes on screen and on ↻. Kept per space in the mod's localStorage, across restarts.
  GitLab's token is looked up by the link's host on this computer: `git credential fill` (e.g. `~/.git-credentials`),
  then `GITLAB_TOKEN` / `GITLAB_ACCESS_TOKEN` only when `GITLAB_HOST` names that host; sent as `PRIVATE-TOKEN`, or as
  a Bearer token when GitLab refuses that. Without one the tab says how to add it.
- **Tools**: the tool calls of the focused terminal's Claude Code session (while a pane without Claude Code has the
  focus, the last one focused that has it). The header: a wrench, `Tools`, the number of calls, `N failed` in red
  when some failed, and at the right the terminal's hero portrait (18px) and name. Under it chips (21px, 11.5px) of
  the seven most used tools with their counts, a dot in the tool's color, and `failed` with its count: a click
  shows only those calls, a second click all of them. Then the calls newest first, each turn under its prompt
  (`›`, one line, dim, with its time; a slash command as `/name args`). A call is a row (radius 6, a 2px bar on its
  left in the tool's color): the tool's name bold in its color (Bash and shells orange `#e5a55d`; Read, Grep, Glob
  blue `#4f9dff`; Edit, Write green `#3fb950`; WebFetch, WebSearch violet `#a371f7`; Agent, Skill gold `#d4ad5c`;
  MCP tools teal `#39c5cf`, named without their `mcp__server__` prefix), its title (Bash: the description; Read:
  the file and the lines; Edit: the file and `−old +new` lines; Grep and Glob: the pattern; Agent: the
  description; an MCP tool: its title, query, url or first text), at the right the time it took and a check (a
  red × and a red tint when it failed; a spinner while the agent works on it, a red dot while it waits for you, `–`
  when it was cut short); under it the detail in the terminal's font (Bash: the command; a file's folder; a
  subagent's type; an MCP tool's server). A click opens it: each input field in a dark box (strings cut at 600
  characters), the result's first 1200 characters (red when it failed), **Copy input** and **Copy result**.
  A subagent's own calls are not listed: its Agent call stands for them. 150 calls are drawn, **Show older · N**
  draws more; 3000 are kept per session, in memory (read again after a restart). Only while the tab is on
  screen: the transcript every 2 s, from where the last read stopped; a new session in the terminal (`/clear`)
  starts the list over.
- **Pins / Notes / MRs / Tools buttons**: a click shows the right sidebar on that tab; a click on the lit one hides it.
  `ctrl-shift-i` toggles the right sidebar.
- **Focus mode**: `F11`, the tab bar's four-corner button or **Focus mode** in the command palette
  (`hots-tabs.focus-mode`) makes the window fullscreen and hides the left sidebar, the right sidebar and the
  Files panel; again brings back what it hid and leaves fullscreen if it entered it. The layout's option
  **Focus mode (F11)** (Settings → Look) picks what it hides: **Sidebars** (default), **Sidebars and status
  bar**, or **Nothing, fullscreen only**. The tab bar stays, so its button lights while focus mode is on.
- **Mouse back / forward**: the side buttons go to the terminal or tab (a pin's, a file's) focused before and
  forward again, across tabs and spaces (up to 50 steps). Commands: `hots-tabs.focus-back`, `hots-tabs.focus-forward`.
- **Reopen a closed tab**: `ctrl-shift-t` brings back the tab closed last, in its place, and again for the one
  before; a closed pin tab comes back too. Claude Code comes back in the conversation it had (`claude --resume`
  with the session id from the status line wrapper), even when it was typed into a shell, and the card keeps its
  hero, MVP and sticky note. Right click the sidebar's empty space: the six newest closes, click one to reopen it.
- **Keys** (`keys.json`, section `layout:Herdr-of-the-Storm`): `cmd-w` / `ctrl-shift-w` close the tab,
  `cmd-shift-w` / `ctrl-shift-x` close the pane, `ctrl-shift-i` the right sidebar, `ctrl-shift-t` / `cmd-shift-t`
  reopen a closed tab, `alt-shift-t` a new tab, `f11` focus mode.

## Built from

Layout tree (`layouts/Herdr-of-the-Storm.json`), root `row`, `title: "Herdr of the Storm"`, `background: canvas`, `titlebar: none`,
`terminal_menu: hots-pane`, one option `focus_mode` (read by `hots-tabs`):

- `sidebar` column 268px: `brand` block `hots-chrome` 46px (`window_drag`); `sidebar-lists` column with
  `spaces` block `hots-sidebar` `{view: "lists"}`; `sidebar-footer` block `hots-chrome` `{footer: true}` 69px.
- `work` column: `tabs` block `hots-tabs` 42px; `work-body` row (padding 8, gap 8): `main` block
  `{tab: "active"}` with pane header `hots-pane` 30px; `panel` column 368px hidden, `panel-body` stack
  `files` (`hots-files`) / `changes` (Herdr's `changes`); `right` stack 300px, `active: pins`, children
  `pins` (`hots-pins`), `notes` (`hots-notes`), `mrs` (`hots-mrs`) and `tools` (`hots-tools`); `status` block `hots-status` 28px.
  A second option `mrs_refresh` (choice `30` / `60` / `120` / `300` seconds, default `60`, read by `hots-mrs`).

Mods:

| Mod | Role |
| --- | --- |
| `hots-sidebar` | better-sidebar 3.10.0 (munza/herdr-mods) with `views/hero-card.js`: the cards, the heroes, `heroes/*.png` (61×61, 92 heroes) |
| `hots-tabs` | tab bar; `new-split.js` the + button; `sideButton()` Pins / Notes / MRs / Tools; `focus-back.js` the mouse history; `focus-mode.js` focus mode (palette entry in `mod.json`) |
| `hots-pane` | pane header and terminal menu (Pin answer first); the hero card's menu with Fork session |
| `hots-chrome` | brand row (`logo.svg`) and footer |
| `hots-files`, `hots-preview`, `hots-confirm` | files panel with git state, file preview, confirm dialogs |
| `hots-menu` | context menus, from Herdr's `menu`: New Terminal / New Claude Code for a space |
| `hots-status` | status bar, from Herdr's `workspace-status`; publishes shared `claude-cards` (every agent's numbers, and Claude Code's session and folder for Fork session) for the cards. `claude.js` reads Claude Code's snapshots; `agents.js` keeps one `ContextReader` per Codex, pi or opencode terminal of this computer: `context/` (reader, strategies), `limits/` (Codex's plan limits), `context-io.js` and `integrations/` (`agent-integrations.sh`, pi's extension, opencode's plugin), from Herdr Roundup's `roundup-pane` |
| `hots-pins` | the Pins tab, the pick dialog and the viewer window; pins in `<home>/pins/*.md` |
| `hots-notes` | the Notes tab; notes in `<home>/notes/<space id>.md` |
| `hots-mrs` | the MRs tab and a card's menu; `mr.js` the links and the chips (pure), `scan.js` the transcripts, `gitlab.js` the token and the API |
| `hots-tools` | the Tools tab; `read.js` the transcript (from an offset), `calls.js` a call's color, title and detail (pure) |
| `hots-reopen` | reopen a closed tab, from Herdr's `reopen-tab`: exact Claude Code sessions, the card's looks, pin tabs, the sidebar's list of closes |

Herdr functions and commands: `spaces`, `focused`, `terminals`, `agents`, `panes`, `shared` / `setShared`,
`exec` (with `on` for remote machines), `hc`, `fs/promises`, `openOverlay`, `run("tab.new" | "pane.focus" |
"layout.select" | "layout.show" | "layout.hide" | "agent.focus" | "terminal.copy")`, `TextareaState`,
`TextView.markdown`, `Background.linear_gradient`, `.loop()`, `on_window_mouse_up("back" | "forward")`,
`layoutOptions`, gpui `window.toggle_fullscreen()`.

Programs it runs: `sh -c cat ~/.cache/herdr-statusline/t*` on each machine with spaces (every few seconds,
for the status bar and the cards); `python3` on a terminal's machine when you pin, every 15 s while the MRs tab is on
screen and every 2 s while the Tools tab is (reads that session's transcript under `~/.claude/projects/`). On Windows without WSL this computer's snapshots are read as files
(`readTextFile`, one per terminal) and a pin runs `powershell -EncodedCommand` instead of `python3`; `git` and `gh` (read-only, sidebar and files panel); `hc machine`; on reopen, `hc ls --all` / `hc get` and
`sh` + `jq` on the closed terminal's machine (reads its snapshot).
For Codex, pi and opencode on this computer, per terminal every 15 s while working and 60 s otherwise: `hc get`
(the foreground pid and title), `hc read` (pi's footer), `ps -wwE` or `/proc/<pid>/environ` (`CODEX_HOME`,
`HC_TERMINAL_ID`), `ps -Ao` + `lsof` (Codex's open rollout), `stat`, `tail -c`, `head -c`, `ls`, `find` on
`~/.codex/sessions/` and `~/.cache/herdr-of-the-storm/context/<agent>/<t>.json`; hourly `rm` of that folder's
files of ended terminals.
Network: none of its own; `gh pr` reaches GitHub for repos hosted there.

The Claude Code numbers come from `extras/claude-code/herdr-statusline.sh`, a status line wrapper that writes one
JSON snapshot per Herdr terminal (`~/.cache/herdr-statusline/<HC_TERMINAL_ID>`):
`{term, at, out, input: {session_id, transcript_path, model, workspace, cwd, cost, context_window, rate_limits}}`.
`extras/claude-code/herdr-resume.sh` (optional, sourced from `~/.bashrc`) reruns `claude --resume <id>` in a
terminal herdr-core lost while Claude Code was running in it. On Windows without WSL,
`extras/claude-code/herdr-statusline.ps1` writes the same snapshot to `%USERPROFILE%\.cache\herdr-statusline\` in
Windows PowerShell (no Git Bash, no `jq`); there is no resume hook for PowerShell.

Art: hero portraits from heroesofthestorm.fandom.com/wiki/Hero (61×61 PNG); the logo is `mods/hots-chrome/logo.svg`.

## Watch out

- **Install the Claude Code status line wrapper with the layout** (README, "Claude Code numbers"): an agent
  that installs the layout copies `layouts/` and `mods/` only, so it must do this step too, asking before it
  changes `~/.claude/settings.json` and passing the person's existing `statusLine` command as the wrapper's
  argument instead of replacing it.
- Without the status line wrapper there are no limits, context or cost: the cards show the program instead.
  It needs `jq`; pins need `python3` on the terminal's machine. On Windows without WSL use
  `herdr-statusline.ps1`, which needs neither: the `.sh` wrapper under Git Bash finds no `jq` there and keeps
  nothing. Codex, pi and opencode on such a computer show no numbers.
- A stack child hidden by an earlier click stays hidden inside the stack: `herdr-app do layout.show '{"id":"pins"}'`.
- Herdr's built-in `"tabs"` stack header labels children by number, so the right sidebar has none: the tab
  bar's buttons are its tabs.
- The status bar's cost is your status line's first `$` figure when it prints one, else Claude Code's
  `cost.total_cost_usd`.
- Mouse history lives in memory: empty after a restart. Heroes are kept per terminal address; a list over 400
  entries is trimmed to live terminals.
- Notes of closed spaces stay as files. Pins and notes live in the app home, outside the mods.
- MRs: only a terminal's current Claude Code session is read; links in a session it ran before the tab first
  looked are not found. MRs on GitLab only (no GitHub PRs). The token never leaves the mod's memory; GitLab is
  reached with `fetch` from the app, so a GitLab behind a VPN needs the VPN on the app's side.
- Codex, pi and opencode: their numbers only where they can be tied to the terminal, never guessed. Codex is
  found by the rollout its process holds open (`lsof`; Herdr starts it as `codex --no-daemon`) or by the thread id
  in its title (`agent-integrations.sh install codex`); pi by its extension's file or its footer on screen
  (rounded); opencode only with its plugin. Terminals on another machine get none. No cost: their files have
  none. The plan limits need the process's environment (`ps -E` on macOS, `/proc` on Linux).
- Read the agents' files through `exec` (the `io` of `context-io.js`), not `fs` or `readTextFile`: in Herdr's WSL
  mode they are Linux paths in the distro. `agent-integrations.sh` there needs `HERDR_APP_HOME` set to the app
  home as the distro sees it (`/mnt/c/Users/<you>/.config/herdr-app`), or its links point nowhere.
- Tools: Claude Code only (Codex, pi and opencode have no transcript it reads); a subagent's calls are not listed.
  On Windows without WSL a transcript line over 64 KB is cut before it is read: a call with a huge input (a big
  Write) can be missing there.
- Built and checked on Herdr App 0.1.20; `hots-files` and `hots-preview` are clones of Herdr 0.1.18's mods.

## Done when

- The left sidebar shows each terminal as a hero card with a portrait and a gold hero name, under its space.
- A working Claude Code agent's card has a blue `WORKING` chip and a light running along its edges; the focused
  card glows violet.
- A Claude Code terminal's card, after its first answer, shows on its third line `time • $cost • used/size` with `NN%` at the right, and the status bar the limits.
- Right-click a card: **MVP this tab** turns it gold with an `MVP` badge, **Reroll hero** changes its portrait,
  **Sticky note…** → RESEARCH slaps a tilted yellow note on it.
- A Codex terminal (`codex --no-daemon`) shows its model and `used/size` on its card after its first answer; focused,
  the status bar shows its model, context and plan limits.
- Right-click a space: **New Terminal** opens a shell tab in it.
- `F11`: the window goes fullscreen without the sidebars; `F11` again brings them back.
- **Notes** shows the same note in every tab of a space and another note in another space; it survives a restart.
- Right-click a Claude Code terminal → **Pin answer** adds a row to **Pins**; clicking it opens the answer;
  **Open in a tab** turns it into a tab with a pin icon.
- Write a GitLab MR link in a Claude Code session, open **MRs**: within 15 s a card shows its title, state,
  approvals and pipeline; a click opens it in the browser. Close that terminal: the card moves under
  **From closed sessions**; **Clear all** takes it away.
- Focus a Claude Code terminal, open **Tools**: its calls are listed newest first under their prompts, a new call
  shows within 2 s; a click on one shows its input and result; the `Bash` chip leaves only Bash calls.
- The mouse's back button returns to the terminal focused before, and to a pin's tab as well.
- Close a tab with Claude Code running, press `ctrl-shift-t`: it is back in place, in the same conversation,
  with the same hero. Right click the sidebar's empty space: the recent closes.
