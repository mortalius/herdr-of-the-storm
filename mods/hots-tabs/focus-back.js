// Herdr of the Storm: browser-style focus history of panes. The mouse's side buttons (and the commands
// hots-tabs.focus-back / hots-tabs.focus-forward) go back to the pane focused before, and forward again,
// across tabs and spaces. Lives in the tab bar, the one copy always shown; tracked from render(), which
// runs on every focus change.
// - A step is { terminal, pane }. A terminal is followed by its address (it keeps it when it moves to
//   another pane): pane.focus {terminal} shows its space and tab.
// - A mod's pane (a pinned answer's tab, a file preview) has no terminal: its space and tab are selected
//   first, then the pane is focused.
import { focused, terminals, panes, spaces, run } from "herdr";

const LIMIT = 50;
const key = (s) => s?.terminal ?? s?.pane ?? null;

export class FocusHistory {
  constructor() {
    this.current = null;
    this.back = [];
    this.forward = [];
    // The step a back/forward jump is heading to: reaching it is not a new step.
    this.jumping = null;
  }

  track() {
    const f = focused();
    const now = f?.terminal ? { terminal: f.terminal, pane: f.pane } : f?.pane ? { pane: f.pane } : null;
    if (!now || key(now) === key(this.current)) return;
    if (key(now) === key(this.jumping)) this.jumping = null;
    else {
      if (this.current) this.back.push(this.current);
      if (this.back.length > LIMIT) this.back.shift();
      this.forward = [];
    }
    this.current = now;
  }

  // Whether step `s` can still be shown, and how.
  show(s) {
    if (s.terminal) {
      if (!terminals().some((x) => x.address === s.terminal)) return false;
      run("pane.focus", { terminal: s.terminal });
      return true;
    }
    const p = panes().find((x) => x.pane === s.pane);
    const space = p && spaces().find((w) => w.tabs.some((tab) => tab.id === p.tab));
    if (!space) return false;
    run("space.select", { id: space.id });
    run("tab.select", { id: p.tab });
    run("pane.focus", { pane: p.pane });
    return true;
  }

  go(from, to) {
    while (from.length) {
      const target = from.pop();
      if (key(target) === key(this.current)) continue;
      // Set before showing: the focus change re-renders the tab bar, which tracks it as this jump.
      const was = this.current;
      this.jumping = target;
      if (!this.show(target)) { this.jumping = null; continue; }
      if (was) to.push(was);
      this.current = target;
      return;
    }
  }

  goBack() { this.go(this.back, this.forward); }
  goForward() { this.go(this.forward, this.back); }
}
