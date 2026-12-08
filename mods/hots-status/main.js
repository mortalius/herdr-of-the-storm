import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, agents, panes, focused, theme, run, window, keys, checking, setShared } from "herdr";
import { readAll, limits, session, human, left, limitColor, ctxColor } from "./claude.js";
import { OtherAgents } from "./agents.js";

const POLL = 4000;

const bar = (pct, color, t) => div().w(28).h(5).flex_none().rounded(3).bg(t.border)
  .child(div().h_full().rounded(3).bg(color).w(`${Math.min(100, Math.max(pct > 0 ? 6 : 0, pct))}%`));
const dot = (t) => div().text_color(t.dim).child("·");

export default class WorkspaceStatus extends View {
  init(_props, cx) {
    this.snaps = {};
    this.target = null;
    this.others = new OtherAgents();
    if (checking()) return;
    this.others.start(cx);
    this.poll(cx);
    cx.timer.every(POLL, (cx) => this.poll(cx));
  }

  poll(cx) {
    if (this.busy || window()?.visible === false) return;
    this.others.see(cx);
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        this.snaps = await readAll();
        this.publish();
      } finally {
        this.busy = false;
        cx.notify();
      }
    });
  }

  // Each terminal's agent session for the sidebar's hero cards, only when it changed (setting re-renders every mod):
  // Codex, pi and opencode from their readers (agents.js), Claude Code from its status line snapshots.
  // #agent-guidance: always update in sync with mods/hots-sidebar/views/hero-card.js (CARDS)
  publish() {
    const cards = this.others.cards();
    for (const [address, s] of Object.entries(this.snaps)) {
      const x = session(s);
      // session, folder: what hots-pane's Fork session resumes, and where (the folder Claude Code started in).
      const folder = s.input?.workspace?.project_dir ?? s.input?.cwd ?? null;
      cards[address] = { used: x.used, size: x.size, model: x.model, cost: x.cost, agent: "claude", session: s.input?.session_id ?? null, folder };
    }
    const json = JSON.stringify(cards);
    if (json === this.published) return;
    this.published = json;
    setShared("claude-cards", cards);
  }

  // The focused terminal's Claude session; after focus moves to a pane without one, the last one shown.
  // Focus on a Codex, pi or opencode terminal makes it the one shown (`other`).
  current() {
    // The Codex, pi or opencode terminal shown before has ended: back to Claude's numbers.
    if (this.other && !this.others.has(this.other.address)) this.other = null;
    const f = focused(), pane = f?.pane && panes().find((p) => p.pane === f.pane);
    if (pane?.terminal && this.others.has(pane.terminal)) {
      this.other = { address: pane.terminal, icon: pane.program?.icon ?? null };
      return null;
    }
    if (pane?.terminal) {
      const id = pane.terminal.split("/").pop();
      const key = Object.keys(this.snaps).find((k) => k.split("/").pop() === id && (k === pane.terminal || !pane.terminal.includes("/")));
      if (key) { this.target = key; this.other = null; }
    }
    return this.target && this.snaps[this.target] ? this.snaps[this.target] : null;
  }

  // Account limits (5-hour, weekly) with the time to reset, then the session's model, context, tokens and cost.
  claude(t) {
    const l = limits(this.snaps), s = this.current();
    if (this.other) return this.otherAgent(t);
    if (!l.five && !l.week && !s) return null;
    const limit = (label, w) => {
      const pct = Math.round(w.used_percentage);
      return h_flex().gap(5).items_center().child(label).child(bar(pct, limitColor(pct, t), t))
        .child(div().text_color(pct >= 50 ? limitColor(pct, t) : t.foreground).child(`${pct}%`))
        .when(Boolean(w.resets_at), (el) => el.child(div().text_color(t.dim).child(left(w.resets_at))));
    };
    const parts = [];
    if (l.five) parts.push(limit("5h", l.five));
    if (l.week) parts.push(limit("wk", l.week));
    if (s) {
      const x = session(s), pct = x.size ? Math.round((x.used / x.size) * 100) : 0;
      if (x.model) parts.push(div().px(5).rounded(4).bg(t.hover).text_color(t.accent).child(x.model));
      parts.push(h_flex().gap(5).items_center().child("ctx").child(bar(pct, ctxColor(x.used, t), t))
        .child(div().text_color(x.used > 350000 ? ctxColor(x.used, t) : t.foreground).child(`${pct}%`))
        .child(div().text_color(t.dim).child(`${human(x.used)}/${human(x.size)}`)));
      const io = [x.tokensIn && `↑${x.tokensIn} ↓${x.tokensOut}`, x.cacheHit && `cache ${x.cacheHit}%`].filter(Boolean).join(" · ");
      if (io) parts.push(div().text_color(t.dim).child(io));
      if (x.cost) parts.push(div().text_color(t.foreground).child(x.cost));
    }
    return h_flex().gap(8).items_center().min_w(0)
      .child(image("icons/claude.svg").size(12))
      .children(parts.flatMap((p, i) => (i ? [dot(t), p] : [p])));
  }

  // The focused Codex, pi or opencode session: its account's plan limits (Codex), model and context.
  otherAgent(t) {
    const card = this.others.cards()[this.other.address], plan = this.others.limits(this.other.address);
    const parts = [];
    for (const w of plan?.windows ?? []) {
      const pct = Math.round(w.used);
      const label = { 300: "5h", 1440: "1d", 10080: "wk" }[w.minutes] ?? `${Math.round(w.minutes / 60)}h`;
      parts.push(h_flex().gap(5).items_center().child(label).child(bar(pct, limitColor(pct, t), t))
        .child(div().text_color(pct >= 50 ? limitColor(pct, t) : t.foreground).child(`${pct}%`))
        .when(w.resetsAt > Date.now(), (el) => el.child(div().text_color(t.dim).child(left(w.resetsAt / 1000)))));
    }
    if (card?.model) parts.push(div().px(5).rounded(4).bg(t.hover).text_color(t.accent).child(card.model));
    if (card?.size) {
      const pct = Math.round((card.used / card.size) * 100);
      parts.push(h_flex().gap(5).items_center().child("ctx").child(bar(pct, ctxColor(card.used, t), t))
        .child(div().text_color(card.used > 350000 ? ctxColor(card.used, t) : t.foreground).child(`${pct}%`))
        .child(div().text_color(t.dim).child(`${human(card.used)}/${human(card.size)}`)));
    }
    if (!parts.length) return null;
    const icon = this.other.icon;
    return h_flex().gap(8).items_center().min_w(0)
      .when(Boolean(icon), (el) => el.child(image(icon).size(12)))
      .children(parts.flatMap((p, i) => (i ? [dot(t), p] : [p])));
  }

  close() {
    this.others?.close();
  }

  // The palette key as actually bound, not a hardcoded one; without a
  // binding the hint stays useful ("commands") instead of lying.
  hint(t) {
    const mac = window()?.platform === "macos";
    const mod = { cmd: mac ? "⌘" : "Ctrl+", ctrl: mac ? "⌃" : "Ctrl+", shift: mac ? "⇧" : "Shift+", alt: mac ? "⌥" : "Alt+", option: mac ? "⌥" : "Alt+" };
    const b = keys().find((k) => k.section === "global" && k.action === "app.palette");
    const parts = b && b.keys.endsWith("--") ? [...b.keys.slice(0, -2).split("-"), "-"] : b?.keys.split("-");
    const key = parts && parts.map((p) => mod[p.toLowerCase()] ?? p.toUpperCase()).join("");
    return key ? `${key}  commands` : "commands";
  }

  render() {
    const t = theme();
    const space = spaces().find(s => s.active);
    const list = agents();
    const needs = list.filter(a => a.status === "blocked").length;
    const label = (icon, text) => h_flex().gap(6).items_center().child(svg(`mods/workspace-chrome/${icon}.svg`).size(13)).child(text);
    const claude = this.claude(t);
    return h_flex().size_full().px(14).gap(16).items_center().bg(t.chrome).border_t(1).border_color(t.border).text_size(11.8).text_color(t.muted)
      .child(label(space?.machine ? "server" : "monitor", space?.machine ?? "This computer"))
      .when(Boolean(space?.branch), el => el.child(label("branch", space.branch)))
      .child(h_flex().gap(6).items_center().child(div().size(6).rounded(3).bg(t.dim)).child(`${list.length} ${list.length === 1 ? "agent" : "agents"}`)
        .when(needs > 0, el => el.child(div().text_color(t.blocked).child(`· ${needs} ${needs === 1 ? "needs" : "need"} you`))))
      .when(Boolean(claude), el => el.child(claude))
      .child(div().flex_1())
      .child(div().id("palette").flex_none().text_color(t.dim).on_click(() => run("app.palette")).child(this.hint(t)));
  }
}
