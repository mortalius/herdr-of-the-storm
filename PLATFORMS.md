# Platform status (temporary)

Which platforms Herdr of the Storm is known to work on, and what is still to check before the layout goes to
the herdr.dev catalog. Delete this file once every column is checked and `RECIPE.md`'s **Watch out** carries
the result.

Built and run on Herdr App 0.1.20, Windows 11, with spaces on a Linux machine added to Herdr as a remote
machine (a WSL distro reached through its own herdr-core, not Herdr's WSL mode). Everything else is read from
the code.

## Status

`yes`: works, checked. `expected`: the code handles it, never run. `no`: known not to work. `partial`: works with
the limits in the notes.

| Feature | Windows + remote Linux | Windows, WSL mode | Windows, no WSL | macOS | Linux |
| --- | --- | --- | --- | --- | --- |
| Layout, sidebar, hero cards, tab bar | yes | expected | yes | expected | expected |
| Window buttons / traffic lights not covered | yes | expected | yes | expected | expected |
| Files panel and file preview | yes | **no** (1) | expected | expected | expected |
| Claude numbers on cards and status bar | yes | expected | **no** (2) | expected | expected |
| Pin answer (Pins panel, pin tab) | yes | expected | **no** (3) | expected (3) | expected |
| Reopen closed tab (`ctrl-shift-t`, sidebar right-click) | yes | partial (4) | partial (4) | partial (4) | partial (4) |
| Sticky notes (look of the handwriting) | yes | yes | yes | expected (5) | expected (5) |
| Mouse back / forward between panes | yes | expected | yes | expected | expected |
| `cmd-*` keys | n/a | n/a | n/a | expected | n/a |

1. `hots-files` and `hots-preview` are clones of Herdr 0.1.18's `files` and `file-preview`. On Windows they
   always list folders with PowerShell (`windows()` in `hots-files/disk.js`, `git.js`). Herdr 0.1.20's own
   `files` also checks `settings().wsl`: in WSL mode local paths are Linux paths and `exec` runs in the
   distro. To fix: port those checks.
2. The status line wrapper (`extras/claude-code/herdr-statusline.sh`) is bash + `jq`, and `hots-status` reads
   its snapshots with `sh -c cat`. Windows without WSL has no `sh`: cards show no cost, context or limits.
   It fails quietly; the layout still works.
3. `hots-pins` runs `python3` on the terminal's machine. Windows without WSL usually has none (or the Store
   stub); macOS has it only with the Command Line Tools.
4. Reopen brings the tab back everywhere. The exact Claude Code session (`claude --resume <id>`, also for a
   Claude typed into a shell) is read from the snapshot on remote machines only: `claudeBack()` in
   `hots-reopen/main.js` skips this computer. To fix: read it locally too where `sh` exists (macOS, Linux,
   WSL mode). Until then a local Claude started from a shell comes back as a plain shell.
5. The note font is `Ink Free` (Windows), then `Segoe Print`, `Comic Sans MS`, `Chalkboard SE`, `cursive`.

## Also before the catalog

- `preview.png` is missing (`README.md` links it): a screenshot of a neutral demo space.
- The repository topic `herdr-layout` is not set, so the catalog does not list it yet.
- Hero portraits (`mods/hots-sidebar/heroes/`) are Blizzard art from the fandom wiki, with no licence of
  their own. Decide whether a catalog listing keeps them.

## How to check a platform

Ask the agent in a Herdr terminal on that platform to do this and fill in its column above.

1. Install by hand as `README.md` says, with the Claude Code wrapper on each machine where Claude runs.
2. `herdr-app check <home>/mods/<mod>` for each of the 12 `hots-*` mods; `herdr-app status` shows
   `"errors": []` and the layout `Herdr-of-the-Storm`.
3. Look at the window (`herdr-app shot <file>.png`): the brand row, hero cards under each space, the tab
   bar, the window buttons or traffic lights clear of the brand and the tabs, folding the sidebar.
4. Files panel: open a folder, expand a subfolder, open a file in the preview.
5. Start Claude Code in a terminal, send it one message: the card's third line shows time, cost and tokens;
   the status bar shows the limits.
6. Right-click that terminal → **Pin answer**: a row in **Pins**; **Open in a tab** makes a pin tab.
7. Close that tab, press `ctrl-shift-t` (`cmd-shift-t` on macOS): it comes back in place, in the same
   conversation (`hc get <terminal> --json` shows `claude --resume <id>`), with the same hero. Right-click
   the sidebar's empty space: the list of recent closes; reopen one from it.
8. Right-click a card → **Sticky note…** → **RESEARCH**: a tilted note on the card, the text readable.
9. Mouse side buttons: back returns to the pane focused before.

Write `yes`, `no` or `partial` with a note, and the Herdr version and OS, into the table.
