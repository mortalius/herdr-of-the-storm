# Herdr of the Storm

A Herdr App layout for directing many coding agents, styled after Heroes of the Storm. Every terminal in the
left sidebar is a hero card: a random hero's portrait, the hero's name in gold, the agent's model, its context
use and cost, and a status chip with a soft light running along the card's edges. A right sidebar holds pinned
Claude answers and one free-text note per space. The status bar carries the Claude Code account limits and the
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
    **Changes**, **Pins**, **Notes** buttons; window buttons on Windows and Linux.
  - **Panes** of the shown tab: radius 10, gap 8, 1px border, the accent color when focused, a 30px header
    (program icon, pane name, terminal id, folder, agent status; on hover rename, split, zoom, close).
  - **Files / Changes** panel, 368px (min 280, max 900), hidden until its button is clicked.
  - **Right sidebar**, 300px (min 220): a stack of **Pins** and **Notes**, chosen by the tab bar's buttons.
  - **Status bar**, 28px: the focused terminal's machine and branch, the number of agents, then for Claude Code:
    the 5-hour and weekly limits (bar, percent, time to reset), the model, the context (bar, percent,
    `244k/1M`), tokens in and out, cache hit and cost. Right: `Ctrl+Shift+P commands`.

**Hero card** (one per terminal, 2px vertical margin, radius 8): a 44px portrait (41px image, radius 6,
1.5px border, a 10px status dot at its corner) with the hero's name under it in gold `#d4ad5c`, bold, 8.5px,
then three lines:

1. the terminal's name (the agent's session title, e.g. `AP-aws-mcp`), and at the right the status chip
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
  `MVP` badge on the portrait, thicker edge sweeps, never dimmed; **Remove MVP** undoes it), **Rename** (the pane's name, shown on the card instead of the terminal's
  title), **Pin answer**, **Sticky note…**, **Reroll hero** (another random hero for that terminal).
- **Sticky notes**: **Sticky note…** offers ready notes (RESEARCH, REVIEW, WAIT, TODO, IDEA, BUG, PROD, each its
  own color) or your own text up to 14 characters in one of seven colors. The note is slapped over the card's
  left side at a random tilt (3° to 9° either way): cartoon paper with a dark outline, a folded corner, a strip
  of tape and a shadow, the text in Ink Free (Segoe Print or Comic Sans where it is missing). A new note drops
  into place with a spring. One note per card; **Remove note** takes it off. The SVGs are written to
  `<home>/data/hots-sidebar/notes/`.
- **Right-click a space**: its menu starts with **New Terminal** and **New Claude Code** (a new tab in that
  space, in its folder), then Herdr's own items.
- **Pins**: right-click a Claude Code terminal → **Pin answer**. With text selected, the answer holding it is
  pinned at once; otherwise a dialog lists the session's last 40 answers (↑/↓, Enter). The Pins tab lists them
  newest first as cards (raised, framed, a gold bar on the left; title, `session · space · age`, × on hover); a click opens a window with the answer as
  Markdown, its prompt, **Copy**, **Go to session** and **Open in a tab**: the pin becomes a tab of the space in
  front, with a pin icon in the tab bar and, under its space in the left sidebar, a card among the hero cards
  (gold bar and pin, the title, "Pinned answer"; lit violet like a focused hero card when shown);
  clicking the pin in the list again brings that tab to the front. **Aa** picks the pin view's font (any
  installed one, or Herdr's) and size, remembered for every pin; by default Segoe UI 13 where it is installed
  (Windows), else Herdr's own font.
- **Notes**: one free-text note per space, shared by every tab, terminal and agent in it. The Notes tab shows
  the shown space's note and its name; it saves a second after typing stops, on blur and on a switch.
  Escape gives the keyboard back to the terminal.
- **Pins / Notes buttons**: a click shows the right sidebar on that tab; a click on the lit one hides it.
  `ctrl-shift-i` toggles the right sidebar.
- **Mouse back / forward**: the side buttons go to the terminal or tab (a pin's, a file's) focused before and
  forward again, across tabs and spaces (up to 50 steps). Commands: `hots-tabs.focus-back`, `hots-tabs.focus-forward`.
- **Reopen a closed tab**: `ctrl-shift-t` brings back the tab closed last, in its place, and again for the one
  before; a closed pin tab comes back too. Claude Code comes back in the conversation it had (`claude --resume`
  with the session id from the status line wrapper), even when it was typed into a shell, and the card keeps its
  hero, MVP and sticky note. Right click the sidebar's empty space: the six newest closes, click one to reopen it.
- **Keys** (`keys.json`, section `layout:Herdr-of-the-Storm`): `cmd-w` / `ctrl-shift-w` close the tab,
  `cmd-shift-w` / `ctrl-shift-x` close the pane, `ctrl-shift-i` the right sidebar, `ctrl-shift-t` / `cmd-shift-t`
  reopen a closed tab, `alt-shift-t` a new tab.

## Built from

Layout tree (`layouts/Herdr-of-the-Storm.json`), root `row`, `background: canvas`, `titlebar: none`,
`terminal_menu: hots-pane`:

- `sidebar` column 268px: `brand` block `hots-chrome` 46px (`window_drag`); `sidebar-lists` column with
  `spaces` block `hots-sidebar` `{view: "lists"}`; `sidebar-footer` block `hots-chrome` `{footer: true}` 69px.
- `work` column: `tabs` block `hots-tabs` 42px; `work-body` row (padding 8, gap 8): `main` block
  `{tab: "active"}` with pane header `hots-pane` 30px; `panel` column 368px hidden, `panel-body` stack
  `files` (`hots-files`) / `changes` (Herdr's `changes`); `right` stack 300px, `active: pins`, children
  `pins` (`hots-pins`) and `notes` (`hots-notes`); `status` block `hots-status` 28px.

Mods:

| Mod | Role |
| --- | --- |
| `hots-sidebar` | better-sidebar 3.10.0 (munza/herdr-mods) with `views/hero-card.js`: the cards, the heroes, `heroes/*.png` (61×61, 92 heroes) |
| `hots-tabs` | tab bar; `new-split.js` the + button; `sideButton()` Pins / Notes; `focus-back.js` the mouse history |
| `hots-pane` | pane header and terminal menu (Pin answer first) |
| `hots-chrome` | brand row (`logo.svg`) and footer |
| `hots-files`, `hots-preview`, `hots-confirm` | files panel with git state, file preview, confirm dialogs |
| `hots-menu` | context menus, from Herdr's `menu`: New Terminal / New Claude Code for a space |
| `hots-status` | status bar, from Herdr's `workspace-status`; publishes shared `claude-cards` for the cards |
| `hots-pins` | the Pins tab, the pick dialog and the viewer window; pins in `<home>/pins/*.md` |
| `hots-notes` | the Notes tab; notes in `<home>/notes/<space id>.md` |
| `hots-reopen` | reopen a closed tab, from Herdr's `reopen-tab`: exact Claude Code sessions, the card's looks, pin tabs, the sidebar's list of closes |

Herdr functions and commands: `spaces`, `focused`, `terminals`, `agents`, `panes`, `shared` / `setShared`,
`exec` (with `on` for remote machines), `hc`, `fs/promises`, `openOverlay`, `run("tab.new" | "pane.focus" |
"layout.select" | "layout.show" | "layout.hide" | "agent.focus" | "terminal.copy")`, `TextareaState`,
`TextView.markdown`, `Background.linear_gradient`, `.loop()`, `on_window_mouse_up("back" | "forward")`.

Programs it runs: `sh -c cat ~/.cache/herdr-statusline/t*` on each machine with spaces (every few seconds,
for the status bar and the cards); `python3` on a terminal's machine when you pin (reads that session's
transcript under `~/.claude/projects/`); `git` and `gh` (read-only, sidebar and files panel); `hc machine`; on reopen, `hc ls --all` / `hc get` and
`sh` + `jq` on the closed terminal's machine (reads its snapshot).
Network: none of its own; `gh pr` reaches GitHub for repos hosted there.

The Claude Code numbers come from `extras/claude-code/herdr-statusline.sh`, a status line wrapper that writes one
JSON snapshot per Herdr terminal (`~/.cache/herdr-statusline/<HC_TERMINAL_ID>`):
`{term, at, out, input: {session_id, transcript_path, model, workspace, cwd, cost, context_window, rate_limits}}`.
`extras/claude-code/herdr-resume.sh` (optional, sourced from `~/.bashrc`) reruns `claude --resume <id>` in a
terminal herdr-core lost while Claude Code was running in it.

Art: hero portraits from heroesofthestorm.fandom.com/wiki/Hero (61×61 PNG); the logo is `mods/hots-chrome/logo.svg`.

## Watch out

- Without the status line wrapper there are no limits, context or cost: the cards show the program instead.
  It needs `jq`; pins need `python3` on the terminal's machine. On Windows without `sh`, sessions on this
  computer show nothing; sessions on a connected Linux or macOS machine work.
- A stack child hidden by an earlier click stays hidden inside the stack: `herdr-app do layout.show '{"id":"pins"}'`.
- Herdr's built-in `"tabs"` stack header labels children by number, so the right sidebar has none: the tab
  bar's buttons are its tabs.
- The status bar's cost is your status line's first `$` figure when it prints one, else Claude Code's
  `cost.total_cost_usd`.
- Mouse history lives in memory: empty after a restart. Heroes are kept per terminal address; a list over 400
  entries is trimmed to live terminals.
- Notes of closed spaces stay as files. Pins and notes live in the app home, outside the mods.
- Built and checked on Herdr App 0.1.20; `hots-files` and `hots-preview` are clones of Herdr 0.1.18's mods.

## Done when

- The left sidebar shows each terminal as a hero card with a portrait and a gold hero name, under its space.
- A working Claude Code agent's card has a blue `WORKING` chip and a light running along its edges; the focused
  card glows violet.
- With the wrapper installed, a card's third line shows `time • $cost • used/size` with `NN%` at the right, and the status bar the limits.
- Right-click a card: **MVP this tab** turns it gold with an `MVP` badge, **Reroll hero** changes its portrait,
  **Sticky note…** → RESEARCH slaps a tilted yellow note on it.
- Right-click a space: **New Terminal** opens a shell tab in it.
- **Notes** shows the same note in every tab of a space and another note in another space; it survives a restart.
- Right-click a Claude Code terminal → **Pin answer** adds a row to **Pins**; clicking it opens the answer;
  **Open in a tab** turns it into a tab with a pin icon.
- The mouse's back button returns to the terminal focused before, and to a pin's tab as well.
- Close a tab with Claude Code running, press `ctrl-shift-t`: it is back in place, in the same conversation,
  with the same hero. Right click the sidebar's empty space: the recent closes.
