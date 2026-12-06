// focus-mode.js: Focus mode, the panes alone on the whole screen. F11 (keys.json), the tab bar's button and the
// command palette (mod.json "palette") run `hots-tabs.focus-mode`. It makes the window fullscreen and hides the
// layout blocks the layout option `focus_mode` names; leaving it shows again only those it hid and leaves
// fullscreen only when it entered it. The state is kept in localStorage, so a reload in focus mode can still leave it.
// #agent-guidance: always update in sync with layouts/Herdr-of-the-Storm.json (option `focus_mode`, ids sidebar/right/panel/status) and keys.json (f11)
//
// This module doesn't import herdr's `window()`: the bare `window` here is gpui's window, the one that can go
// fullscreen. It only works inside a host call (a render, a click); from the command loop the switch is left
// for the next render.
import { layout, layoutOptions, run, window as appWindow } from "herdr";

const KEY = "focus-mode";
const BLOCKS = {
  sidebars: ["sidebar", "right", "panel"],
  all: ["sidebar", "right", "panel", "status"],
  fullscreen: [],
};

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export class FocusMode {
  constructor() {
    try { this.state = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { this.state = null; }
    if (!this.state || typeof this.state !== "object") this.state = null;
    this.pendingFullscreen = null;
  }

  get on() { return Boolean(this.state); }

  save() {
    try {
      if (this.state) localStorage.setItem(KEY, JSON.stringify(this.state));
      else localStorage.removeItem(KEY);
    } catch {}
  }

  // Ask for fullscreen on or off: at once when this is a host call, else at the next render.
  fullscreen(want) {
    if (Boolean(appWindow()?.fullscreen) === want) return;
    try { window.toggle_fullscreen(); this.pendingFullscreen = null; }
    catch { this.pendingFullscreen = want; }
  }

  // Called from render: finish a fullscreen switch the command loop couldn't make.
  settle() {
    if (this.pendingFullscreen === null) return;
    const want = this.pendingFullscreen;
    this.pendingFullscreen = null;
    if (Boolean(appWindow()?.fullscreen) === want) return;
    try { window.toggle_fullscreen(); } catch {}
  }

  toggle() {
    if (this.on) this.leave();
    else this.enter();
  }

  enter() {
    const root = layout();
    const ids = BLOCKS[layoutOptions().focus_mode] ?? BLOCKS.sidebars;
    const hid = ids.filter(id => { const node = find(root, id); return node && !node.hidden; });
    const madeFullscreen = !appWindow()?.fullscreen;
    this.state = { hid, madeFullscreen };
    this.save();
    for (const id of hid) run("layout.hide", { id });
    if (madeFullscreen) this.fullscreen(true);
  }

  leave() {
    const { hid = [], madeFullscreen = false } = this.state ?? {};
    this.state = null;
    this.save();
    for (const id of hid) run("layout.show", { id });
    if (madeFullscreen) this.fullscreen(false);
  }
}
