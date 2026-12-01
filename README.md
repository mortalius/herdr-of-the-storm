# Herdr of the Storm

A [Herdr App](https://herdr.dev) layout for directing many coding agents, styled after Heroes of the Storm:
every terminal is a hero card with its agent's status, context and cost; pinned Claude answers and one note
per space sit in a right sidebar; the status bar shows your Claude Code limits; the mouse's side buttons jump
between the terminals you used.

![Herdr of the Storm](preview.png)

What it looks like and how it behaves: [RECIPE.md](RECIPE.md). Built on Herdr App 0.1.18.

## Install

Ask the agent in your Herdr terminal:

> Add the Herdr layout from github.com/mortalius/herdr-of-the-storm

Or by hand, from a clone of this repository (`<home>` is `~/.config/herdr-app`):

1. Copy each folder of `mods/` into `<home>/mods/` and `layouts/Herdr-of-the-Storm.json` into `<home>/layouts/`.
   Copy a folder somewhere else on the same disk first and then move it in whole: Herdr reads a new folder at once.
2. Merge the `layout:Herdr-of-the-Storm` section of `keys.json` into `<home>/keys.json`.
3. `herdr-app do layout.switch '{"name":"Herdr-of-the-Storm"}'`. `ctrl-shift-l` switches back to your layout.

### Claude Code numbers (optional, on each machine where Claude Code runs)

The limits, context and cost come from a status line wrapper. Needs `jq`; pins also need `python3`.

```sh
cp extras/claude-code/herdr-statusline.sh ~/.claude/ && chmod +x ~/.claude/herdr-statusline.sh
```

Then in `~/.claude/settings.json`, with your own status line as the argument if you have one:

```json
"statusLine": { "type": "command", "command": "~/.claude/herdr-statusline.sh /path/to/your-statusline.sh", "refreshInterval": 5 }
```

`extras/claude-code/herdr-resume.sh` reopens the Claude Code session a terminal was running when herdr-core
lost it (a machine restart, `hc server stop`): copy it to `~/.claude/` and add to `~/.bashrc`

```sh
[ -f ~/.claude/herdr-resume.sh ] && . ~/.claude/herdr-resume.sh
```

## What it runs

Read-only `git` and `gh` in your spaces' folders (sidebar, files panel), `hc machine`, `sh -c cat` of the
snapshot folder on each machine with spaces every few seconds, and `python3` on a terminal's machine when you
pin an answer. The mods write under the Herdr app home only (`pins/`, `notes/`, their own data); the agent
integrations in the top-left menu, inherited from herdr-roundup, change an agent's config only when you switch
one on. No network of its own; `gh` reaches GitHub for repositories hosted there.

## Credits and licence

Apache-2.0 (`LICENSE`). Built from [herdr-roundup](https://github.com/carstenlucke/herdr-roundup),
[better-sidebar](https://github.com/munza/herdr-mods) and Herdr App's own mods; details and other parts in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Heroes of the Storm and its hero portraits are trademarks and copyright of Blizzard Entertainment, Inc. This is a
non-commercial fan project, not affiliated with or endorsed by Blizzard; the portraits are not covered by this
repository's licence.
