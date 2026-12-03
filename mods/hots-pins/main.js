// Pinned agent answers. One mod, three roles by props().view:
// - none: the panel (a layout block) listing the pins; a click opens one in a window.
// - "pick": the dialog the terminal menu's "Pin answer" opens, props {terminal, selected}. With text
//   selected in the terminal it pins the answer holding it at once; otherwise, or when no answer holds
//   it, it lists the session's last answers to pick from.
// - "font": the popup of the view's Aa button, the pin view's font and size (shared FONT, kept in shared.json).
// - "view": one pin rendered as Markdown, props {id}: a window, or with props {tab: true} a tab's only
//   pane (the window's "Open in a tab"), which the tab bar and the sidebar list as they list a file's tab.
// The terminal menu is hots-pane (a clone of hots-pane), the layout root's `terminal_menu`.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, TextView, InputState, Input } from "gpui-base";
import { props, run, openOverlay, closeOverlay, notify, theme, shared, setShared, terminals, panes, focused, nextCommand, checking, fonts } from "herdr";
import { REV, sessionTurns, findSelected, answer, titleOf, savePin, listPins, readPin, removePin, ago } from "./pins.js";

const icon = (name, size, color) => svg(`mods/workspace-chrome/${name}.svg`).size(size).flex_none().text_color(color);
const stop = (_e, cx) => cx.stop_propagation();
// The hero cards' gold (hots-sidebar's hero-card.js GOLD).
const GOLD = "#d4ad5c";

// The picker for a terminal; with text selected there, the answer holding it is pinned at once.
// #agent-guidance: always update in sync with mods/hots-pane/main.js (the "Pin answer" row opens the same dialog)
function openPicker(term) {
  if (term.selection) run("terminal.copy");
  openOverlay({ mod: "hots-pins", kind: "dialog", width: 560, height: 460, props: { view: "pick", terminal: term.address, selected: Boolean(term.selection) } });
}

// {pin id: pane}: the tabs showing a pin, so opening it again brings its tab to the front.
const TABS = "hots-pins.tabs";
const PIN_ICON = "mods/workspace-chrome/pin.svg";
// The pin view's font, chosen in the Aa popup: {family?, size?} in shared.json. family "" is Herdr's own
// font; unset, Segoe UI, which reads Russian better than Herdr's Geist, where it is installed (Windows).
const FONT = "hots-pins.font";
const READING_FONT = "Segoe UI";
const SIZE = { min: 10, max: 24, default: 13 };
function pinFont() {
  const f = shared(FONT) ?? {}, all = fonts();
  const family = f.family === "" ? null : f.family && all.includes(f.family) ? f.family : all.includes(READING_FONT) ? READING_FONT : null;
  const size = Math.min(SIZE.max, Math.max(SIZE.min, Number(f.size) || SIZE.default));
  return { family, size };
}
const setFont = (change) => setShared(FONT, { ...(shared(FONT) ?? {}), ...change });

// A mod's tab runs no program, so it has no icon of its own; the shared "mod-icons" map gives it one.
// #agent-guidance: always update in sync with mods/hots-tabs/main.js (modIcon) and mods/hots-sidebar/views/agents.js (tabRow reads "mod-icons")
function publishIcon() {
  const icons = shared("mod-icons") ?? {};
  if (icons["hots-pins"] !== PIN_ICON) setShared("mod-icons", { ...icons, "hots-pins": PIN_ICON });
}

const tabOf = (id) => {
  const pane = shared(TABS)?.[id];
  return pane && panes().some((p) => p.pane === pane) ? pane : null;
};

export function openPin(id) {
  const pane = tabOf(id);
  if (pane) return run("pane.focus", { pane });
  openOverlay({ mod: "hots-pins", kind: "window", key: `agent-pin-${id}`, width: 780, height: 660, props: { view: "view", id } });
}

export default class AgentPins extends View {
  init(_props, cx) {
    this.view = props()?.view ?? "panel";
    if (checking()) return;
    publishIcon();
    if (this.view === "pick") return this.initPick(cx);
    if (this.view === "view") return this.initView(cx);
    if (this.view === "font") return this.initFont(cx);
    this.pins = [];
    this.rev = null;
    this.hovered = null;
    this.reload(cx);
    // `herdr-app do hots-pins.pick` (or a key bound to it): the picker for the focused terminal.
    cx.spawn(async () => {
      for (;;) {
        const cmd = await nextCommand();
        if (cmd !== "pick") continue;
        const f = focused(), pane = f?.pane && panes().find((p) => p.pane === f.pane);
        const term = pane?.terminal && terminals().find((x) => x.address === pane.terminal);
        if (term) openPicker(term);
        else notify({ title: "Focus a Claude session to pin its answer", level: "info", timeout: 3000 });
      }
    });
    // Another copy (the picker, a window) saved or removed a pin: shared REV moved.
    cx.timer.every(1500, (cx) => { if (shared(REV) !== this.rev) this.reload(cx); });
  }

  reload(cx) {
    this.rev = shared(REV);
    cx.spawn(async (cx) => {
      try { this.pins = await listPins(); } catch (e) { this.error = String(e); }
      cx.notify();
    });
  }

  render() {
    if (this.view === "pick") return this.renderPick();
    if (this.view === "view") return this.renderView();
    if (this.view === "font") return this.renderFont();
    return this.renderPanel();
  }

  // ---- panel

  renderPanel() {
    const t = theme(), pins = this.pins ?? [];
    const row = (p) => {
      const hovered = this.hovered === p.id;
      // A card: raised and framed, with the hero cards' gold as an edge on its left; brighter on hover.
      return h_flex().id(`pin-${p.id}`).relative().mx(8).pl(14).pr(8).py(7).gap(8).rounded(8)
        .items_start().cursor_pointer().bg(t.raised).border_1().border_color(t.border)
        .hover((s) => s.bg(t.hover).border_color(GOLD + "80"))
        .child(div().absolute().left(5).top(8).bottom(8).w(3).rounded(2).bg(hovered ? GOLD : GOLD + "99"))
        .on_hover((on, cx) => { if (on) this.hovered = p.id; else if (hovered) this.hovered = null; cx.notify(); })
        .on_click(() => openPin(p.id))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().text_color(t.foreground).child(p.title || "(empty)"))
          .child(div().truncate().text_size(11.5).text_color(t.dim)
            .child([p.session, p.space && p.space !== p.session ? p.space : "", ago(p.created)].filter(Boolean).join(" · "))))
        .when(hovered, (el) => el.child(div().id(`unpin-${p.id}`).size(20).flex_none().rounded(5).flex().items_center().justify_center()
          .hover((s) => s.bg(t.selected)).on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); removePin(p.id).catch((e) => notify({ title: "Could not remove the pin", body: String(e), level: "error" })); })
          .child(icon("x", 13, t.muted))));
    };
    return v_flex().size_full().min_h(0).bg(t.chrome).border_l(1).border_color(t.border).text_size(12.8)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(icon("pin", 14, t.muted))
        .child(div().text_color(t.foreground).child("Pins"))
        .child(div().text_color(t.dim).child(pins.length ? String(pins.length) : "")))
      .child(pins.length
        ? v_flex().id("pins-list").flex_1().min_h(0).py(8).gap(6).overflow_y_scroll().children(pins.map(row))
        : v_flex().p(16).gap(6).text_color(t.dim)
          .child(div().text_color(t.muted).child("No pins yet"))
          .child(div().text_size(12).child("Select part of a Claude answer in a session, right-click it and choose Pin answer. Without a selection you pick from the session's last answers.")));
  }

  // ---- picker dialog

  initPick(cx) {
    const p = props();
    this.terminal = p.terminal;
    this.state = "loading";
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
    // copy_on_select (on by default) and the menu's terminal.copy leave the selection in the clipboard.
    const selected = p.selected ? cx.read_from_clipboard() ?? "" : "";
    cx.spawn(async (cx) => {
      try {
        this.session = await sessionTurns(this.terminal);
        if (this.session.error) { this.state = "error"; return; }
        if (selected) {
          const hit = findSelected(this.session.turns, selected);
          if (hit) return this.pin(hit.turn, hit.markdown);
          this.note = "The selected text is not in this session's recent answers. Pick the answer:";
        }
        this.state = this.session.turns.length ? "list" : "empty";
      } catch (e) {
        this.session = { error: String(e) };
        this.state = "error";
      } finally {
        cx.notify();
      }
    });
  }

  async pin(turn, markdown) {
    try {
      const meta = await savePin(this.session, turn, markdown);
      notify({ title: "Pinned", body: meta.title, level: "success", timeout: 3000 });
    } catch (e) {
      notify({ title: "Could not pin the answer", body: String(e), level: "error" });
    }
    closeOverlay(props().overlay);
  }

  renderPick() {
    const t = theme();
    const turns = this.state === "list" ? [...this.session.turns].reverse() : [];
    const box = v_flex().id("pick").track_focus(this.handle).size_full().min_h(0).p(6).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "escape") return closeOverlay(props().overlay);
        if (!turns.length) return;
        if (e.key === "down") this.at = (this.at + 1) % turns.length;
        else if (e.key === "up") this.at = (this.at + turns.length - 1) % turns.length;
        else if (e.key === "enter") return this.pin(turns[this.at], answer(turns[this.at]));
        else return;
        cx.notify();
      })
      .child(h_flex().h(34).flex_none().px(8).gap(8).items_center()
        .child(icon("pin", 14, t.muted))
        .child(div().text_color(t.foreground).child("Pin an answer"))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(this.terminal ?? "")));
    if (this.state === "loading") return box.child(div().p(10).text_color(t.dim).child("Reading the session…"));
    if (this.state === "error") return box.child(div().p(10).text_color(t.muted).child(this.session?.error ?? "Error"));
    if (this.state === "empty") return box.child(div().p(10).text_color(t.dim).child("This session has no answers yet."));
    return box
      .when(Boolean(this.note), (el) => el.child(div().px(10).pb(6).text_size(12).text_color(t.muted).child(this.note)))
      .child(v_flex().id("pick-list").flex_1().min_h(0).gap(1).overflow_y_scroll()
        .children(turns.map((turn, i) => v_flex().id(`turn-${i}`).px(10).py(6).gap(2).rounded(7).cursor_pointer()
          .when(i === this.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
          .on_click(() => this.pin(turn, answer(turn)))
          .child(div().truncate().text_color(t.foreground).child(titleOf(answer(turn)) || "(empty)"))
          .child(div().truncate().text_size(11.5).text_color(t.dim).child(`↳ ${turn.prompt.split("\n")[0]}`)))));
  }

  // ---- viewer window

  initView(cx) {
    this.id = props().id;
    this.tab = Boolean(props().tab);
    cx.spawn(async (cx) => {
      try { this.doc = await readPin(this.id); } catch (e) { this.error = `This pin is gone (${e}).`; }
      cx.notify();
    });
  }

  // The window becomes a tab in the space in front. The new pane is recorded (TABS) once it shows
  // (at most five looks, 200ms apart: the window's timers end when it closes), then the window goes.
  toTab(cx, title) {
    if (this.tabRequested) return;
    this.tabRequested = true;
    const overlay = props().overlay, before = new Set(panes().map((p) => p.pane)), space = focused()?.space;
    const name = title.length > 40 ? `${title.slice(0, 39)}…` : title;
    run("tab.new", { name, mod: "hots-pins", props: { view: "view", id: this.id, tab: true }, ...(space ? { space } : {}) });
    const look = (tries, cx) => {
      const made = panes().find((p) => p.mod === "hots-pins" && !before.has(p.pane));
      if (!made && tries > 0) return cx.timer.after(200, (cx) => look(tries - 1, cx));
      if (made) {
        // The pane header shows the pin's title, not the mod's name.
        run("pane.rename", { pane: made.pane, name });
        const live = Object.fromEntries(Object.entries(shared(TABS) ?? {}).filter(([, pane]) => panes().some((p) => p.pane === pane)));
        setShared(TABS, { ...live, [this.id]: made.pane });
      }
      closeOverlay(overlay);
    };
    look(5, cx);
  }

  renderView() {
    const t = theme(), p = this.doc, m = p?.meta ?? {};
    const live = Boolean(m.terminal) && terminals().some((x) => x.address === m.terminal);
    const button = (id, label, act) => div().id(id).px(8).h(24).flex().items_center().rounded(6).text_color(t.muted)
      .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", stop).on_click((_e, cx) => act(cx)).child(label);
    const bar = h_flex().h(40).flex_none().px(12).gap(8).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .child(icon("pin", 14, t.accent))
      .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(m.title || "Pin"))
      .when(Boolean(p), (el) => el.child(button("copy", "Copy", (cx) => {
        cx.write_to_clipboard(p.markdown);
        notify({ title: "Copied the answer", level: "success", timeout: 2000 });
      })))
      .when(live, (el) => el.child(button("go", "Go to session", () => run("agent.focus", { terminal: m.terminal }))))
      .child(button("font", "Aa", () => openOverlay({ mod: "hots-pins", kind: "popup", width: 270, height: 400, props: { view: "font" } })))
      .when(Boolean(p) && !this.tab, (el) => el.child(button("to-tab", "Open in a tab", (cx) => this.toTab(cx, m.title || "Pin"))))
      // A tab closes from the tab bar.
      .when(!this.tab, (el) => el.child(div().id("close").size(24).flex_none().rounded(6).flex().items_center().justify_center()
        .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop).on_click(() => closeOverlay(props().overlay))
        .child(icon("x", 14, t.muted))));
    const font = pinFont();
    const root = v_flex().size_full().min_h(0).bg(t.background).overflow_hidden().text_size(font.size)
      .when(Boolean(font.family), (el) => el.font_family(font.family))
      .when(!this.tab, (el) => el.border_1().border_color(t.border).rounded(10)).child(bar);
    if (this.error) return root.child(div().p(16).text_color(t.muted).child(this.error));
    if (!p) return root.child(div().p(16).text_color(t.dim).child("Loading…"));
    const when = m.answered ? new Date(m.answered).toLocaleString() : "";
    return root
      .child(v_flex().flex_none().px(16).pt(10).pb(8).gap(6).border_b(1).border_color(t.border).on_mouse_down("left", stop)
        .child(div().text_size(font.size - 1.5).text_color(t.dim).child([m.session, m.space && m.space !== m.session ? m.space : "", when].filter(Boolean).join(" · ")))
        .when(Boolean(m.prompt), (el) => el.child(div().pl(8).border_l(2).border_color(t.border).text_size(font.size - 1).text_color(t.muted)
          .child(m.prompt.length > 300 ? `${m.prompt.slice(0, 300)}…` : m.prompt))))
      .child(div().id("pin-body").flex_1().min_h(0).px(16).py(10).on_mouse_down("left", stop)
        .child(TextView.markdown(`pin-md-${this.id}`, p.markdown).selectable(true).scrollable(true).raw_html(false).size_full()));
  }

  // ---- the font popup

  initFont(cx) {
    this.query = "";
    this.input = InputState.new({ placeholder: "Filter fonts" });
    this.input.on("change", (_e, cx) => { this.query = this.input.value(); cx.notify(); });
    this.input.focus();
    this.all = [...new Set(fonts())].sort((a, b) => a.localeCompare(b));
  }

  renderFont() {
    const t = theme(), cur = pinFont(), stored = shared(FONT) ?? {};
    const q = this.query.trim().toLowerCase();
    const list = this.all.filter((f) => !q || f.toLowerCase().includes(q));
    const step = (id, label, by) => div().id(id).size(24).flex_none().flex().items_center().justify_center().rounded(6)
      .text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click(() => setFont({ size: Math.min(SIZE.max, Math.max(SIZE.min, cur.size + by)) })).child(label);
    const row = (id, label, family, chosen) => h_flex().id(id).h(26).flex_none().px(8).gap(8).items_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click(() => setFont({ family }))
      .child(div().w(12).flex_none().text_color(t.accent).child(chosen ? "✓" : ""))
      .child(div().flex_1().min_w(0).truncate().text_color(chosen ? t.foreground : t.muted)
        .when(Boolean(family), (el) => el.font_family(family)).child(label));
    return v_flex().id("font").size_full().min_h(0).p(6).gap(6).bg(t.popover).text_size(12.8)
      .on_key_down((e) => { if (e.key === "escape") closeOverlay(props().overlay); })
      .child(h_flex().h(30).flex_none().px(8).gap(4).items_center()
        .child(div().flex_1().text_color(t.foreground).child("Size"))
        .child(step("smaller", "−", -1))
        .child(div().w(26).text_center().text_color(t.foreground).child(String(cur.size)))
        .child(step("bigger", "+", 1))
        .child(div().id("reset").ml(6).px(6).h(24).flex().items_center().rounded(6).text_size(11.5).text_color(t.dim)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Segoe UI 13, or Herdr's font where Segoe UI is missing")
          .on_click(() => setShared(FONT, null)).child("Reset")))
      .child(h_flex().h(28).flex_none().px(8).items_center().rounded(6).bg(t.background).border_1().border_color(t.border)
        .child(Input.new(this.input).flex_1().h_full().text_size(12).text_color(t.foreground)))
      .child(v_flex().id("font-list").flex_1().min_h(0).gap(1).overflow_y_scroll()
        .when(!q, (el) => el.child(row("font-app", "Herdr's font", "", stored.family === "")))
        .children(list.map((f) => row(`font-${f}`, f, f, cur.family === f && stored.family !== ""))));
  }
}
