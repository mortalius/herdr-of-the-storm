// The numbers of the agents that aren't Claude Code (Codex, pi, opencode) for the hero cards and the
// status bar: one ContextReader (context/reader.js, from Herdr Roundup) per terminal of this computer
// running one of them. The reader finds the agent's own session file or integration file and keeps a
// reading { used, window, percent, model, at }; Codex also offers its account's plan limits to the
// store (limits/store.js). Claude Code isn't here: its numbers come from its status line wrapper
// (claude.js). Terminals of another machine get none (registry.js).
import { agents, panes } from "herdr";
import { ContextReader, sweep } from "./context/reader.js";
import { strategyFor } from "./context/registry.js";
import { homeDir, makeIo } from "./context-io.js";
import { sharedStore } from "./limits/store.js";

const SWEEP_EVERY = 60 * 60_000;

export class OtherAgents {
  constructor() {
    this.readers = new Map(); // address → ContextReader
    this.io = null;
    this.closed = false;
    this.swept = 0;
  }

  // The home folder where exec runs, then the io; until then (and with no sh: Windows without WSL)
  // nothing is read. init's cx outlives the call: its timer gives hc get a deadline.
  start(cx) {
    cx.spawn(async () => {
      const home = await homeDir().catch(() => null);
      if (!home || this.closed) return;
      this.io = makeIo({ home, after: (ms, f) => cx.timer.after(ms, f), limits: sharedStore });
    });
  }

  // Each terminal that runs Codex, pi or opencode, from the agents (every space) and the panes
  // (one whose program reports no status yet); its status sets how often its reader looks.
  terminals() {
    const all = new Map();
    for (const p of panes()) if (p.terminal) all.set(p.terminal, { terminal: p.terminal, status: p.status, app: p.app, program: p.program });
    for (const a of agents()) all.set(a.address, { terminal: a.address, status: a.status, app: a.app, program: a.program });
    return [...all.values()].filter((t) => strategyFor(t));
  }

  // Called on every poll with that call's cx: new terminals get a reader, gone ones lose theirs.
  see(cx) {
    if (!this.io || this.closed) return;
    const live = new Set();
    for (const t of this.terminals()) {
      live.add(t.terminal);
      let r = this.readers.get(t.terminal);
      if (!r) this.readers.set(t.terminal, (r = new ContextReader(this.io)));
      r.see(t, true, cx);
    }
    for (const [address, r] of this.readers) if (!live.has(address)) { r.close(); this.readers.delete(address); }
    // The integration files of ended terminals, once an hour.
    if (Date.now() - this.swept > SWEEP_EVERY) {
      this.swept = Date.now();
      const io = this.io;
      cx.spawn(async () => { await sweep(io, [...live]).catch(() => 0); });
    }
  }

  // { address: { used, size, model, cost } } in the form claude.js gives the cards. A reading without
  // tokens (pi's footer: a percent of a rounded window) is turned into tokens. No cost: their files
  // don't say one.
  cards() {
    const cards = {};
    for (const [address, r] of this.readers) {
      const x = r.reading;
      if (!x) continue;
      const size = x.window ?? 0;
      const used = x.used ?? (size && x.percent != null ? Math.round((x.percent / 100) * size) : 0);
      cards[address] = { used, size, model: x.model ?? "", cost: "", agent: r.strategy?.id ?? null };
    }
    return cards;
  }

  // The plan limits of the account the terminal's agent runs on (Codex), or null.
  limits(address) {
    const r = this.readers.get(address);
    return r?.account ? sharedStore.get(r.account) : null;
  }

  has(address) {
    return this.readers.has(address);
  }

  close() {
    this.closed = true;
    for (const r of this.readers.values()) r.close();
    this.readers.clear();
  }
}
