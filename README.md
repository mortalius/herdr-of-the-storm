# Herdr of the Storm

**Command a squad of coding agents like a Heroes of the Storm team.** Every terminal is a hero card with its
agent's live status, context and cost; pinned Claude answers and per-space notes sit beside the panes, and the
status bar tracks your Claude Code limits.

![Herdr of the Storm](preview.png)

A [Herdr App](https://herdr.dev) layout, built on Herdr App 0.1.20. The full brief of how it looks and behaves,
to the pixel: [RECIPE.md](RECIPE.md).

## Features

### Hero cards: every terminal in the sidebar

- **A hero per terminal**: a random portrait out of 92 heroes, the hero's name in gold. A terminal keeps its
  hero through restarts and a resumed session; live terminals don't share one while free heroes remain.
- **Agent status at a glance**: a `WORKING` / `NEEDS YOU` / `DONE` / `IDLE` chip and a light running along
  the card's edges, fast and red when the agent needs you, slow and gold when it's done.
- **The session's numbers**: model, time since last activity, cost and `used/size` tokens, the context percent
  turning yellow at 35% and red and pulsing at 50%. For Claude Code, Codex, pi and opencode (Codex, pi and
  opencode without a cost: their files don't say one).
- **The focused card glows violet**; clicking a card focuses its terminal.
- **Right-click a card**:
  - **MVP this tab**: the card turns gold with an `MVP` badge and is never dimmed.
  - **Rename**: the name shown on the card.
  - **Pin answer**: keep one of the agent's answers (see Pins).
  - **Sticky note…**: slap a tilted cartoon note on the card: RESEARCH, REVIEW, WAIT, TODO, IDEA, BUG, PROD
    or your own text in one of seven colors.
  - **Reroll hero**: another portrait.

### Sidebar

- Spaces grouped by machine ("This computer", then each connected machine), terminals under each space as a
  tree of hero cards; a **Spaces** / **Agents** switch, search and fold.
- Each space shows its git branch, its worktrees nested under it and its pull request's status (through `gh`).
- Right-click a space: **New Terminal** or **New Claude Code** in that space's folder.
- Right-click the sidebar's empty space: the six most recently closed tabs, click one to bring it back.

### Tab bar and panes

- Tabs with program icon, status spinner or dot; drag to reorder, double-click to rename, the mouse wheel
  switches tabs, right-click for Rename / New tab / Close.
- A split **+** button: a new Claude Code tab in one click, or pick Claude Code or Terminal.
- Panes with rounded frames and a header: program, name, terminal id, folder, agent status; on hover rename,
  split, zoom and close.
- **Focus mode** (`F11`, the four-corner button or the command palette): fullscreen with the panes alone;
  Settings → Look picks whether it hides the sidebars, the sidebars and the status bar, or nothing.

### Files and preview

- A **Files** panel with git state (changed, added, untracked), an All / Changed filter and file search.
- A **Changes** panel (Herdr's own) for diffs.
- File preview for code, Markdown, JSON, tables, images and PDFs; open in a tab or the editor, reveal in the
  file manager, copy the path, or hand `@path` to the tab's agent.

### Pins: keep an agent's best answers

- Right-click a Claude Code terminal → **Pin answer**: the answer holding the selected text, or one of the
  session's last 40 answers.
- The **Pins** sidebar lists them newest first; one opens as Markdown with its prompt, **Copy**, **Go to
  session** and **Open in a tab** (a pin tab, with its own card in the sidebar).
- Pick the font and size pins are read in.

### Notes: one note per space

- Free text shared by every tab and agent in the space, saved as you type, kept across restarts.

### MRs: the merge requests your agents talk about

- GitLab MR links written in a space's Claude Code sessions (by you or Claude) collect in the **MRs** sidebar,
  one list per space.
- Each card shows the title, the project, the state (open, draft, merged, closed), approvals (`✓ 2/2`, who
  approved on hover), the pipeline and whether it can be merged or what blocks it; a colored edge sums it up.
- **Approve** right on the card (as you, with your GitLab token); right-click to revoke it.
- Click to open it in the browser; right-click for Copy link, Go to session, Refresh, Remove.
- MRs of sessions that are gone move down to **From closed sessions**, with **Clear all**.
- Refreshed while the tab is on screen: every minute by default (Settings → Look → **MRs refresh**).

### Tools: what the agent is doing, call by call

- The **Tools** sidebar lists the tool calls of the focused Claude Code session, newest first, under the prompt
  that led to them.
- Each call shows the tool in its color (shell, read, edit, web, agent, MCP), what it worked on (the command's
  description, the file and lines, the pattern, the URL), how long it took and whether it failed; still running
  shows a spinner.
- Click a call for its full input and the start of its result, with Copy buttons.
- Chips filter by tool, or to the failed calls only.

### Status bar

- The focused terminal's machine and branch, the number of agents.
- Claude Code's 5-hour and weekly limits (bar, percent, time to reset), the model, the context (bar, percent,
  `244k/1M`), tokens in and out, cache hit rate and cost.
- On a Codex, pi or opencode terminal: its model and context, and for Codex its plan's 5-hour and weekly limits.

### Navigation and recovery

- **Mouse back / forward buttons** jump between the terminals and tabs you used, across spaces (50 steps).
- **Reopen a closed tab** (`ctrl-shift-t`): back in its place; Claude Code comes back in the same
  conversation (`claude --resume`), with the same hero, MVP and sticky note.
- With the optional resume hook, a terminal lost to a reboot reopens its Claude Code session by itself.

### Keys

| Key | Does |
| --- | --- |
| `F11` | focus mode |
| `ctrl-shift-t` / `cmd-shift-t` | reopen the last closed tab |
| `ctrl-shift-w` / `cmd-w` | close the tab |
| `ctrl-shift-x` / `cmd-shift-w` | close the pane |
| `ctrl-shift-i` | show or hide the right sidebar |
| `alt-shift-t` | new tab |
| mouse back / forward | the terminal focused before / after |

Commands for your own keys: `hots-tabs.focus-mode`, `hots-tabs.focus-back`, `hots-tabs.focus-forward`,
`hots-tabs.close`, `hots-tabs.close-pane`.

### Platforms

Built on Windows with spaces on a Linux machine; Windows in WSL mode, macOS and Linux are covered by the code.
Windows without WSL (Claude Code in PowerShell or cmd terminals) has its own status line wrapper (below) and
needs no `jq` or `python3` (branches and PR status still need `git` and `gh` on the Windows PATH); there the resume hook, the Codex, pi and opencode numbers and the files panel's
disk search are not available.

## Install

Ask the agent in your Herdr terminal:

> Add the Herdr layout from github.com/mortalius/herdr-of-the-storm

Or by hand, from a clone of this repository (`<home>` is `~/.config/herdr-app`):

1. Copy each folder of `mods/` into `<home>/mods/` and `layouts/Herdr-of-the-Storm.json` into `<home>/layouts/`.
   Copy a folder somewhere else on the same disk first and then move it in whole: Herdr reads a new folder at once.
2. Merge the `layout:Herdr-of-the-Storm` section of `keys.json` into `<home>/keys.json`.
3. **Claude Code's status line wrapper** (required for the numbers, on each machine where Claude Code runs;
   see below).
4. `herdr-app do layout.switch '{"name":"Herdr-of-the-Storm"}'`. `ctrl-shift-l` switches back to your layout.

### Claude Code numbers (required)

The cards' model, context and cost and the status bar's limits come from a status line wrapper: without it
Claude Code terminals show no numbers. It needs `jq` (macOS 15 and later ship it; older macOS: `brew install
jq`); pins and the MRs and Tools tabs also need `python3`. The MRs tab reads GitLab with the token git keeps for the
MR's host (`git credential fill`, e.g. `~/.git-credentials`), or `GITLAB_TOKEN` when `GITLAB_HOST` names that host;
a token with `read_api` is enough to read, approving needs `api`.

```sh
cp extras/claude-code/herdr-statusline.sh ~/.claude/ && chmod +x ~/.claude/herdr-statusline.sh
```

Then set `statusLine` in `~/.claude/settings.json`. **If you already have a status line, keep it**: pass its
command as the wrapper's argument, so it still shows as before:

```json
"statusLine": { "type": "command", "command": "~/.claude/herdr-statusline.sh /path/to/your-statusline.sh", "refreshInterval": 5 }
```

Without one of your own: `"command": "~/.claude/herdr-statusline.sh"`. Restart Claude Code sessions to pick it
up. Check: after the first answer, `ls ~/.cache/herdr-statusline/` lists the terminal's id (`t5`).

**Windows without WSL** (Claude Code running natively in Herdr's PowerShell or cmd terminals): use
`herdr-statusline.ps1` instead. It runs in the Windows PowerShell every Windows has, so it needs neither Git Bash
nor `jq` (the `.sh` wrapper without `jq` shows your status line and keeps no numbers). Copy it to
`%USERPROFILE%\.claude\` and write its path with forward slashes (Claude Code runs the status line in Git Bash when
Git for Windows is installed, where a backslash is an escape):

```json
"statusLine": { "type": "command", "command": "powershell -NoProfile -ExecutionPolicy Bypass -File C:/Users/<you>/.claude/herdr-statusline.ps1", "refreshInterval": 5 }
```

Your own status line goes after it as its command and arguments, run with the same input:
`... herdr-statusline.ps1 powershell -NoProfile -File C:/Users/<you>/.claude/statusline.ps1`. Check:
`dir %USERPROFILE%\.cache\herdr-statusline` lists the terminal's id. Pins need nothing more there: they are read
with PowerShell, not `python3`.

Agents installing the layout: do this step too, ask before changing `~/.claude/settings.json`, and wrap the
person's existing `statusLine` command instead of replacing it.

### Codex, pi and opencode numbers (optional)

Their cards show the model and context, and Codex its plan limits in the status bar, from their own session
files; nothing to install for the basics:

- **Codex**: found through the session file it holds open (`lsof`), as Herdr starts it (`codex --no-daemon`).
  For Codex started otherwise, or without `lsof`, switch on the thread id in its title.
- **pi**: its footer's rounded percent on screen; its extension gives the exact numbers and the model.
- **opencode**: nothing without its plugin.

`mods/hots-status/integrations/agent-integrations.sh` switches these on and off (it edits the agent's config,
keeping a backup, so ask the person first). It needs `jq`. In Herdr's WSL mode set `HERDR_APP_HOME` to the
app home as the distro sees it (`/mnt/c/Users/<you>/.config/herdr-app`).

```sh
sh ~/.config/herdr-app/mods/hots-status/integrations/agent-integrations.sh status
sh ~/.config/herdr-app/mods/hots-status/integrations/agent-integrations.sh install codex     # or pi, opencode
sh ~/.config/herdr-app/mods/hots-status/integrations/agent-integrations.sh uninstall codex   # undoes exactly that
```

`extras/claude-code/herdr-resume.sh` reopens the Claude Code session a terminal was running when herdr-core
lost it (a machine restart, `hc server stop`): copy it to `~/.claude/` and add to `~/.bashrc`

```sh
[ -f ~/.claude/herdr-resume.sh ] && . ~/.claude/herdr-resume.sh
```

## What it runs

Read-only `git` and `gh` in your spaces' folders (sidebar, files panel), `hc machine`, `sh -c cat` of the
snapshot folder on each machine with spaces every few seconds, and `python3` on a terminal's machine when you
pin an answer every 15 seconds while the MRs tab is on screen and every 2 seconds while the Tools tab is (on Windows without WSL: the snapshots are read as files, and `powershell` when you pin or the MRs or Tools tab reads).
The MRs tab also runs `git credential fill` for a GitLab host and reads its API (`GET` of the MR and its approvals; `POST …/approve` or `…/unapprove` when you click Approve or Revoke approval). For Codex, pi and opencode terminals on this computer: `hc get` / `hc read`, `ps` (or
`/proc/<pid>/environ`), `lsof`, `stat`, `tail`, `head`, `ls` and `find` on their session files under
`~/.codex/sessions/` and on `~/.cache/herdr-of-the-storm/context/`, every 15 to 60 seconds per terminal; `rm` of
that folder's files of ended terminals. The mods write under the Herdr app home only (`pins/`, `notes/`, their own data). No network
of its own besides the MRs tab's GitLab reads; `gh` reaches GitHub for repositories hosted there.

## Credits and licence

Apache-2.0 (`LICENSE`). Parts come from Herdr App's own mods and other open-source work:
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Hero portraits from
[heroesofthestorm.fandom.com](https://heroesofthestorm.fandom.com/wiki/Hero).
