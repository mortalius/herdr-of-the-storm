// Herdr of the Storm: browser-style focus history of terminals. The mouse's side buttons (and the commands
// hots-tabs.focus-back / hots-tabs.focus-forward) go back to the terminal focused before, and forward again,
// across tabs and spaces: pane.focus {terminal} shows its space and tab. Lives in the tab bar, the one copy
// always shown; tracked from render(), which runs on every focus change.
import { focused, terminals, run } from "herdr";

const LIMIT = 50;

export class FocusHistory {
  constructor() {
    this.current = null;
    this.back = [];
    this.forward = [];
    // The terminal a back/forward jump is heading to: reaching it is not a new step.
    this.jumping = null;
  }

  track() {
    const now = focused()?.terminal;
    if (!now || now === this.current) return;
    if (now === this.jumping) this.jumping = null;
    else {
      if (this.current) this.back.push(this.current);
      if (this.back.length > LIMIT) this.back.shift();
      this.forward = [];
    }
    this.current = now;
  }

  go(from, to) {
    const live = new Set(terminals().map((x) => x.address));
    while (from.length) {
      const target = from.pop();
      if (!live.has(target) || target === this.current) continue;
      if (this.current) to.push(this.current);
      this.current = target;
      this.jumping = target;
      run("pane.focus", { terminal: target });
      return;
    }
  }

  goBack() { this.go(this.back, this.forward); }
  goForward() { this.go(this.forward, this.back); }
}
