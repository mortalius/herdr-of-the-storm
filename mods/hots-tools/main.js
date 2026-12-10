// Tool calls: the right sidebar's Tools tab (layout stack `right`, child `tools`, beside `pins`, `notes` and `mrs`);
// the tab bar's Tools button is in hots-tabs. It follows the Claude Code session of the focused terminal (the last
// focused one that runs Claude Code while another kind of pane has the focus) and lists its tool calls newest
// first, under the prompt of the turn that made them: the tool, what it worked on, how long it took, whether it
// failed. A click opens a call: its input and the start of its result, with Copy buttons. The chips under the
// header filter by tool, or to the failed calls.
// Read only while the tab is on screen: the session's transcript every 2 s, from where the last read stopped.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, shared, panes, terminals, focused, layout, window, settings, notify, checking } from "herdr";
import { readCalls } from "./read.js";
import { KIND_COLORS, kindOf, shortName, describe, duration, clock } from "./calls.js";

const ICON = "mods/hots-tools/wrench.svg";
const chrome = (name) => `mods/workspace-chrome/${name}.svg`;
const icon = (path, size, color) => svg(path).size(size).flex_none().text_color(color);
const stop = (_e, cx) => cx.stop_propagation();

// {address: heroId} of the hero cards (hots-sidebar), for the portrait of the session's terminal.
const HEROES = "hots-sidebar.heroes";

const TICK = 2000;
// Calls kept per session, and drawn at first ("Show older" draws more).
const KEEP = 3000;
const PAGE = 150;
const CHIPS = 7;

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The Tools tab is on screen: the right sidebar shows, on this tab, in a visible window.
function onScreen() {
  const right = find(layout(), "right");
  return window()?.visible !== false && Boolean(right) && !right.hidden && right.active === "tools";
}

const isClaude = (address) => terminals().some((x) => x.address === address && x.program?.key === "claude");
const paneOf = (address) => panes().find((p) => p.terminal === address);
const time = (ts) => Date.parse(ts) || 0;

export default class ToolCalls extends View {
  init(_props, cx) {
    if (checking()) return;
    // address: {path, session, offset, turns: [{text, ts, calls: [call]}], byId: {id: call}, count, errors, error?}
    // call: {id, name, input, ts, result?: {err, text, ts}}
    this.sessions = new Map();
    this.address = null;
    this.reading = false;
    this.open = new Set();
    this.filter = null;
    this.limit = PAGE;
    this.shown = false;
    cx.timer.every(TICK, (cx) => { if (onScreen() && this.address) this.read(this.address, cx); });
  }

  // The session followed: the focused terminal when it runs Claude Code, else the one followed before while it lives.
  follow() {
    const f = focused(), a = f?.shown ?? f?.terminal;
    if (a && a !== this.address && isClaude(a)) {
      this.address = a;
      this.open.clear();
      this.filter = null;
      this.limit = PAGE;
    } else if (this.address && !terminals().some((x) => x.address === this.address)) this.address = null;
    return this.address;
  }

  read(address, cx) {
    if (this.reading) return;
    this.reading = true;
    const prev = this.sessions.get(address);
    cx.spawn(async (cx) => {
      try {
        const r = await readCalls(address, prev && { path: prev.path, offset: prev.offset });
        if (r.error) this.sessions.set(address, { ...(prev ?? this.empty()), error: r.error });
        else this.take(address, r);
      } catch (e) {
        this.sessions.set(address, { ...(prev ?? this.empty()), error: String(e.message ?? e) });
      } finally {
        this.reading = false;
      }
      cx.notify();
    });
  }

  empty() {
    return { path: "", session: "", offset: 0, turns: [], byId: {}, count: 0, errors: 0 };
  }

  // New items: a prompt starts a turn, a call joins the last turn, a result finds its call.
  take(address, r) {
    let s = this.sessions.get(address);
    // Another transcript (a new session in that terminal, /clear): start over.
    if (!s || s.path !== r.path) s = this.empty();
    s = { ...s, path: r.path, session: r.session, offset: r.offset, error: null };
    for (const it of r.items ?? []) {
      if (it.k === "p") s.turns.push({ text: it.text, ts: it.ts, calls: [] });
      else if (it.k === "u") {
        if (!s.turns.length) s.turns.push({ text: null, ts: it.ts, calls: [] });
        const call = { id: it.id, name: it.name, input: it.input, ts: it.ts };
        s.turns[s.turns.length - 1].calls.push(call);
        if (it.id) s.byId[it.id] = call;
        s.count++;
      } else if (it.k === "r") {
        const call = s.byId[it.id];
        if (!call || call.result) continue;
        call.result = { err: it.err, text: it.text, ts: it.ts };
        if (it.err) s.errors++;
      }
    }
    // Keep the newest KEEP calls, dropping whole turns.
    while (s.count > KEEP && s.turns.length > 1) {
      const old = s.turns.shift();
      for (const c of old.calls) { delete s.byId[c.id]; s.count--; if (c.result?.err) s.errors--; }
    }
    this.sessions.set(address, s);
  }

  render(cx) {
    if (checking()) return div();
    try {
      const address = this.follow(), visible = onScreen();
      // Coming on screen, or another session followed: read at once rather than at the next tick.
      if (visible && address && (!this.shown || !this.sessions.has(address))) this.read(address, cx);
      this.shown = visible;
      return this.renderPanel(address);
    } catch (e) {
      notify({ title: "Tools tab", body: String(e?.stack ?? e), level: "error" });
      return div();
    }
  }

  renderPanel(address) {
    const t = theme(), s = address ? this.sessions.get(address) : null;
    const pane = address ? paneOf(address) : null, hero = address ? shared(HEROES)?.[address] : null;
    const name = pane?.name || pane?.title || address || "";
    const head = h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(icon(ICON, 14, t.muted))
      .child(div().flex_none().text_color(t.foreground).child("Tools"))
      .child(div().flex_none().text_color(t.dim).child(s?.count ? String(s.count) : ""))
      .when(Boolean(s?.errors), (el) => el.child(div().flex_none().text_size(11.5).font_bold().text_color(t.blocked ?? "#f85149").child(`${s.errors} failed`)))
      .child(h_flex().flex_1().min_w(0).gap(6).justify_end().items_center()
        .when(typeof hero === "string" && !hero.startsWith("-"), (el) => el.child(image(`mods/hots-sidebar/heroes/${hero}.png`).size(18).flex_none().rounded(4)))
        .child(div().min_w(0).truncate().text_color(t.dim).child(name)));
    const root = v_flex().size_full().min_h(0).bg(t.chrome).border_l(1).border_color(t.border).text_size(13).child(head);
    const say = (title, text) => root.child(v_flex().p(16).gap(6).text_color(t.dim)
      .child(div().text_color(t.muted).child(title)).child(div().text_size(12.5).child(text)));
    if (!address) return say("No Claude Code session", "Focus a terminal that runs Claude Code: its tool calls show up here, newest first.");
    if (!s) return say("Reading the session…", "");
    if (s.error === "no-session" || s.error === "no-transcript") return say("No transcript yet", "The session shows here after Claude Code's first answer (its status line names the transcript).");
    if (s.error && !s.count) return say("Could not read the session", s.error);
    if (!s.count) return say("No tool calls yet", "Every tool Claude calls in this session shows up here: what it worked on, how long it took, whether it failed.");
    return root.child(this.renderChips(s, t)).child(this.renderList(s, address, t));
  }

  // The most used tools as chips, then the failed calls; a click filters, a second click clears.
  renderChips(s, t) {
    const counts = new Map();
    for (const turn of s.turns) for (const c of turn.calls) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, CHIPS);
    const chip = (key, text, n, col) => {
      const on = this.filter === key;
      return h_flex().id(`chip-${key}`).h(21).px(7).gap(5).flex_none().items_center().rounded(5).cursor_pointer()
        .text_size(11.5).bg(on ? col + "33" : t.raised).border_1().border_color(on ? col : t.border)
        .text_color(on ? t.foreground : t.muted).hover((st) => st.border_color(col + "99"))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.filter = on ? null : key; this.limit = PAGE; cx.notify(); })
        .child(div().size(6).flex_none().rounded(3).bg(col))
        .child(text).child(div().text_color(t.dim).child(String(n)));
    };
    const bad = t.blocked ?? "#f85149";
    return h_flex().flex_none().px(8).py(8).gap(5).flex_wrap().border_b(1).border_color(t.border)
      .children(top.map(([n, k]) => chip(n, shortName(n).name, k, KIND_COLORS[kindOf(n)] ?? t.dim)))
      .when(s.errors > 0, (el) => el.child(chip(":errors", "failed", s.errors, bad)));
  }

  renderList(s, address, t) {
    const status = paneOf(address)?.status;
    const pick = this.filter === ":errors" ? (c) => c.result?.err : this.filter ? (c) => c.name === this.filter : () => true;
    // Newest first: the turns from the last, each under its prompt with its calls from the last; up to this.limit calls.
    const rows = [];
    let left = this.limit, more = 0;
    for (let ti = s.turns.length - 1; ti >= 0; ti--) {
      const turn = s.turns[ti], calls = turn.calls.filter(pick);
      if (!calls.length) continue;
      if (left <= 0) { more += calls.length; continue; }
      const last = ti === s.turns.length - 1;
      rows.push(this.turnRow(turn, ti, t));
      for (let ci = calls.length - 1; ci >= 0; ci--) {
        if (left-- <= 0) { more += ci + 1; break; }
        rows.push(this.callRow(calls[ci], last ? status : null, t));
      }
    }
    if (more) {
      rows.push(div().id("older").mx(8).my(6).h(28).flex().items_center().justify_center().rounded(6).cursor_pointer()
        .text_size(12).text_color(t.muted).bg(t.raised).border_1().border_color(t.border)
        .hover((st) => st.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { this.limit += 2 * PAGE; cx.notify(); })
        .child(`Show older · ${more}`));
    }
    if (!rows.length) rows.push(div().px(16).py(12).text_size(12.5).text_color(t.dim).child("No calls match."));
    return v_flex().id("tool-list").flex_1().min_h(0).pb(8).overflow_y_scroll().children(rows);
  }

  turnRow(turn, i, t) {
    return h_flex().id(`turn-${i}`).flex_none().mx(8).mt(10).mb(3).gap(6).items_start()
      .tooltip(turn.text ?? "")
      .child(div().flex_none().text_size(12).text_color(t.dim).child("›"))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.muted).child(turn.text ?? "Before the first prompt"))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(clock(turn.ts)));
  }

  // One call: the tool's name in its kind's color and the title; the detail under them in the terminal's font;
  // at the right the time it took and its outcome. Open: its input and the start of its result.
  callRow(c, status, t) {
    const kind = kindOf(c.name), col = KIND_COLORS[kind] ?? t.muted, bad = t.blocked ?? "#f85149";
    const { name } = shortName(c.name), { title, detail } = describe(c.name, c.input);
    const open = this.open.has(c.id), mono = settings()?.font_family ?? "JetBrains Mono";
    const r = c.result, err = Boolean(r?.err);
    // Without a result: running while the agent works, waiting on you while it is blocked, else cut short.
    const pending = !r && (status === "working" || status === "blocked");
    const took = r ? duration(time(r.ts) - time(c.ts)) : pending ? duration(Date.now() - time(c.ts)) : "";
    const mark = err ? icon(chrome("x"), 12, bad)
      : r ? icon(chrome("check"), 12, t.dim)
      : status === "blocked" ? div().size(8).flex_none().rounded(4).bg(bad)
      : pending ? icon(chrome("spinner"), 12, KIND_COLORS.read).spin(900)
      : div().flex_none().text_size(11).text_color(t.dim).child("–");
    const markTip = err ? "Failed" : r ? "Done" : status === "blocked" ? "Waiting for you" : pending ? "Running" : "No result (interrupted)";
    const row = v_flex().id(`call-${c.id}`).relative().flex_none().mx(8).my(1).pl(12).pr(8).py(6).gap(2).rounded(6)
      .cursor_pointer().bg(open ? t.raised : t.chrome).border_1().border_color(open ? t.border : t.chrome)
      .when(err, (el) => el.bg(bad + "14"))
      .hover((st) => st.bg(t.hover))
      .child(div().absolute().left(4).top(7).bottom(7).w(2).rounded(1).bg(err ? bad : col + "bb"))
      .on_click((_e, cx) => { if (open) this.open.delete(c.id); else this.open.add(c.id); cx.notify(); })
      .child(h_flex().gap(7).items_center().min_w(0)
        .child(div().flex_none().text_size(12).font_bold().text_color(col).child(name))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).text_color(t.foreground).child(title || ""))
        .child(div().flex_none().text_size(11).text_color(err ? bad : t.dim).child(took))
        .child(div().id(`mark-${c.id}`).flex_none().tooltip(`${markTip} · ${clock(c.ts)}`).child(mark)))
      .when(Boolean(detail), (el) => el.child(div().truncate().font_family(mono).text_size(11.5).text_color(t.dim).child(detail)));
    return open ? row.child(this.details(c, mono, t)) : row;
  }

  details(c, mono, t) {
    const bad = t.blocked ?? "#f85149", r = c.result;
    const value = (v) => typeof v === "string" ? v : JSON.stringify(v, null, 1);
    const input = Object.entries(c.input ?? {});
    const block = (text, color, bg) => div().w_full().px(8).py(6).rounded(5).bg(bg).border_1().border_color(t.border)
      .font_family(mono).text_size(11.5).text_color(color).whitespace_normal().child(text);
    const button = (id, label, text) => div().id(id).h(22).px(7).flex_none().flex().items_center().rounded(5).text_size(11.5)
      .text_color(t.muted).hover((st) => st.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(text); notify({ title: `Copied the ${label.toLowerCase().replace("copy ", "")}`, level: "success", timeout: 2000 }); })
      .child(label);
    const section = (label) => div().text_size(11).font_bold().text_color(t.dim).child(label);
    return v_flex().id(`open-${c.id}`).pt(6).gap(5).w_full().min_w(0).cursor_default()
      .on_click((_e, cx) => cx.stop_propagation())
      .child(h_flex().items_center().child(section(c.name).flex_1().min_w(0).truncate())
        .child(div().flex_none().text_size(11).text_color(t.dim).child(clock(c.ts))))
      .children(input.map(([k, v]) => v_flex().gap(2).min_w(0)
        .child(div().text_size(11).text_color(t.dim).child(k))
        .child(block(value(v), t.foreground, t.chrome))))
      .when(Boolean(r), (el) => el.child(section(r.err ? "Error" : "Result"))
        .child(block(r.text || "(empty)", r.err ? bad : t.muted, r.err ? bad + "14" : t.chrome)))
      .child(h_flex().gap(4)
        .child(button(`copy-in-${c.id}`, "Copy input", JSON.stringify(c.input ?? {}, null, 2)))
        .when(Boolean(r?.text), (el) => el.child(button(`copy-out-${c.id}`, "Copy result", r.text))));
  }
}
