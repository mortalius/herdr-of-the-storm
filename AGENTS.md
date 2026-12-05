# AGENTS.md

Guidance for coding agents working in this repository. Claude Code loads it through `CLAUDE.md`.

Herdr of the Storm is a Herdr App layout: `layouts/Herdr-of-the-Storm.json`, the `mods/hots-*` it needs and
the `layout:Herdr-of-the-Storm` section of `keys.json`. `RECIPE.md` describes what it does, `README.md` how to
install it, `extras/claude-code/` holds the Claude Code status line wrapper and resume hook.

- **Platform checks:** [PLATFORMS.md](PLATFORMS.md) (temporary) says which platforms are checked, what is
  known not to work, and how to check a platform. Running the layout on a new platform, follow its
  "How to check a platform" and fill in the table.
- The mods, the layout and the keys section are copied here from a Herdr app home where they are built and
  run; change them there and copy them back whole, or they drift.
- Public repository: no personal names, hosts, paths or session titles in files, screenshots or examples.

## Building on it

The app home's own `AGENTS.md`, `herdr.d.ts` and `gpui-kit.d.ts` are the API reference. What follows cost a
debugging session each and is not obvious from them.

**Check every change:** `herdr-app check <home>/mods/<mod>` (it runs `init()` for real, so guard side effects
with `checking()`), then `herdr-app status` with `"errors": []`, then `herdr-app shot <file>.png` and look at it.
A view that throws renders empty with no message: wrap the suspect code in `try/catch` and `notify()` the error.

**gpui and Herdr pitfalls**

- The color `"transparent"` throws and blanks the whole view; use `"#00000000"`.
- Elements can't rotate. An SVG can: write it to a file under the app home (`data/<mod>/`) and draw it with
  `image()` (sticky notes). A `data:` URI never draws. `image()` caches by path, so name the file by a hash of
  its content.
- `transition` / `spring` animate a target that changes between renders, and nothing outside a View has a
  timer: force the second render by bumping a `shared` key in a microtask. Never call `setShared` inside a
  render; defer it (`Promise.resolve().then(...)`).
- Closing an overlay ends its pending async work: finish (await the write), then `closeOverlay`.
- `tab.new` with `focus: false` does not start a mod in that tab until it shows.
- A mod tab's pane header shows the mod's name: `pane.rename` the new pane, found by polling `panes()`.
- `border_color` is one color for all four sides: a colored edge or accent bar is an absolute child div.
- `localStorage` is per mod and per props. `shared` / `setShared` is one store for every mod, kept in
  `shared.json`, and setting it re-renders every mod.
- Install a mod by moving a complete folder into `mods/`: Herdr reads a new folder at once, and a `main.js`
  seen before its `mod.json` docks the mod into the layout as a panel.
- Herdr's shipped mods are replaced at start: to change one, `mod.clone` it and edit the clone. Clones never
  follow Herdr's updates; `hots-files` and `hots-preview` are still Herdr 0.1.18's (see PLATFORMS.md).
- A layout clone does not take its `layout:<name>` section of `keys.json` along.
- A status line wrapper `exec`s the person's status line, never in `$(...)`: scripts that key state by their
  parent process see a new one on every refresh.

**Between mods.** Mods can't import from each other. Shared code is copied (`hots-pane/close.js` =
`hots-tabs/close.js`) and the copies carry `#agent-guidance: always update in sync with <path>` on both sides;
follow those directives. Mods talk through `shared` keys:

| Key | Holds | Written by | Read by |
| --- | --- | --- | --- |
| `hots-sidebar.heroes` | `{address: heroId}` | hots-sidebar (first sight), hots-pane (Reroll), hots-reopen | hots-sidebar |
| `hots-sidebar.spotlight` | `{address: true}`, MVP cards | hots-pane (card menu), hots-reopen | hots-sidebar |
| `hots-sidebar.notes` | `{address: {text, color, tilt, at}}`, sticky notes | hots-pane (sticky popup), hots-reopen | hots-sidebar |
| `hots-pins.tabs` | `{pinId: pane}`, pin tabs | hots-pins, hots-reopen | hots-sidebar, hots-reopen |
| `hots-reopen.pins` | closed pin tabs | hots-sidebar (`closed-pins.js`), hots-reopen | hots-reopen |
| `mod-icons` | `{mod: iconPath}` for mod tabs | hots-pins | hots-tabs, hots-sidebar |
| `claude-cards` | `{address: {used, size, model, cost}}` | hots-status | hots-sidebar |
| `hots-confirm.open` | the open close dialog | hots-pane, hots-tabs; hots-confirm clears it | hots-confirm, hots-pane, hots-tabs |

A terminal's `address` is `<machine>/<terminal>` on another machine, the bare terminal id on this one.
