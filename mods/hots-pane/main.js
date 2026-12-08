// A pane's header: the program's icon, the pane's name, its id, the folder and the agent's status; on hover,
// rename, split, zoom and close. Props from the app: { pane, terminal }. The same mod is the layout's
// `terminal_menu`: props { tab: "pane", target: { pane, terminal }, overlay } draw the right-click menu.
//
// - The id is the terminal's address (`t7`, what `hc` takes); a mod pane shows its pane id, shortened.
//   Double-click it: copied to the clipboard.
// - A name: double-click it, the pencil on hover, or Rename in the menu; all run Herdr's `pane.rename`.
// - Closing asks first as "Ask before closing a pane" in the menu says (close.js, shared with hots-tabs).

import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, spaces, terminals, props, run, theme, settings, home, layout, openOverlay, shared, setShared } from "herdr";
import { closePane, givenName, fallbackName } from "./close.js";
import { menuView, shortcut } from "./menu.js";
import { folder, paneId, paneFrame } from "./header-text.js";
import { initSticky, stickyView, noteOf, unstick } from "./sticky.js";

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

// Herdr's pane menu (`menu`, tab "pane") item for item, with Close pane going through closePane.
// A terminal shown outside a tab (a layout terminal block, a window) has no pane to rename, split,
// zoom or close: its pane is the block's id. Those rows (`inTab`) go, as in Herdr's menu, and with
// Close pane the choice of when closing asks.
const inTab = (target) => panes().some((p) => p.pane === target.pane);

// Herdr of the Storm: pins a Claude answer to the hots-pins panel. With a selection, the
// answer holding it; terminal.copy puts the selection in the clipboard for the picker to read.
// #agent-guidance: always update in sync with mods/hots-pins/main.js (openPicker)
const pinRow = (term) => ({ label: "Pin answer", icon: "pin", act: () => {
  if (term.selection) run("terminal.copy");
  openOverlay({ mod: "hots-pins", kind: "dialog", width: 560, height: 460, props: { view: "pick", terminal: term.address, selected: Boolean(term.selection) } });
} });

// Fork session: Claude Code running in a card's terminal goes on as a second, independent session in a new tab of
// its space: `claude --resume <id> --fork-session` in the session's folder starts a new session id with the
// conversation so far, and the original carries on untouched. The session and its folder come from hots-status
// (`claude-cards`, the status line snapshot); the program running there now must be Claude Code.
// #agent-guidance: always update in sync with mods/hots-sidebar/views/hero-card.js (forkable: the menu's height) and mods/hots-status/main.js (publish: session, folder)
const CARDS = "claude-cards";
function forkable(address) {
  const term = terminals().find((t) => t.address === address), card = shared(CARDS)?.[address];
  return term?.program?.key === "claude" && card?.session ? card : null;
}
const forkRow = (target, card) => ({ label: "Fork session", icon: "mods/hots-pane/git-fork.svg", head: "Claude Code", act: () => {
  const tab = panes().find((p) => p.pane === target.pane)?.tab;
  const space = tab && spaces().find((s) => s.tabs.some((t) => t.id === tab));
  run("tab.new", { name: "Claude Code", ...(space ? { space: space.id } : {}), ...(card.folder ? { folder: card.folder } : {}),
    argv: ["claude", "--resume", card.session, "--fork-session"] });
} });

// A hero card's right-click menu (hots-sidebar's hero-card.js opens it with props `card`, sized to these rows).
// #agent-guidance: always update in sync with mods/hots-sidebar/views/hero-card.js (HEROES_KEY, MVP, the menu's row count)
const HEROES_KEY = "hots-sidebar.heroes", MVP = "hots-sidebar.spotlight";
// Two groups, a line between them (menuView's `sep`): the card's looks and its answer (MVP, Pin answer, Sticky
// note, Reroll hero), then the pane itself (Rename, Close; Close as the pane header's ×, through closePane).
// Between them, while Claude Code runs there, a third under the heading "Claude Code": Fork session.
function cardRows(target) {
  const term = terminals().find((t) => t.address === target.terminal), address = target.terminal;
  const mvp = Boolean(shared(MVP)?.[address]), claude = forkable(address);
  const pane = inTab(target) ? [
    { label: "Rename", icon: "square-pen", sep: true, act: () => run("pane.rename", { pane: target.pane }), keys: shortcut(["pane.rename"]) },
    { label: "Close", icon: "x", act: () => closePane(target.pane), keys: shortcut(["hots-tabs.close-pane", "pane.close"]) },
  ] : [];
  return [
    { label: mvp ? "Remove MVP" : "MVP this tab", icon: "mods/hots-pane/sparkles.svg", act: () => {
      const all = { ...(shared(MVP) ?? {}) };
      if (mvp) delete all[address]; else all[address] = true;
      setShared(MVP, all);
    } },
    ...(term ? [pinRow(term)] : []),
    { label: "Sticky note…", icon: "mods/hots-pane/sticky-note.svg", act: () =>
      openOverlay({ mod: "hots-pane", kind: "popup", width: 300, height: noteOf(address) ? 232 : 196, props: { sticky: address } }) },
    ...(noteOf(address) ? [{ label: "Remove note", icon: "x", act: () => unstick(address) }] : []),
    // "-<id>": hero-card.js picks another hero than <id> on its next render.
    { label: "Reroll hero", icon: "mods/hots-pane/dices.svg", act: () => {
      const heroes = shared(HEROES_KEY);
      if (!heroes) return;
      const cur = String(heroes[address] ?? "");
      setShared(HEROES_KEY, { ...heroes, [address]: cur.startsWith("-") ? cur : `-${cur}` });
    } },
    ...(claude ? [forkRow(target, claude)] : []),
    ...pane,
  ];
}

function menuRows(target) {
  const all = terminals(), term = all.find((t) => t.address === target.terminal);
  const parent = term?.parent && all.find((t) => t.address === term.parent);
  const pane = target.pane, tabbed = inTab(target);
  return [
    ...(term ? [pinRow(term)] : []),
    { label: "Rename", icon: "square-pen", inTab: true, act: () => run("pane.rename", { pane }), keys: shortcut(["pane.rename"]) },
    { label: "Split right", icon: "panel-right", inTab: true, act: () => run("pane.split", { direction: "right", pane }), keys: shortcut(["pane.split:right"]) },
    { label: "Split down", icon: "panel-bottom", inTab: true, act: () => run("pane.split", { direction: "down", pane }), keys: shortcut(["pane.split:down"]) },
    { label: "Zoom", icon: "square", inTab: true, act: () => run("pane.zoom", { pane }), keys: shortcut(["pane.zoom"]) },
    ...(term ? [term.labels?.["herdr.right-click"] === "program"
      ? { label: "Use Herdr right-click menu", icon: "terminal", act: () => run("terminal.right_click", { terminal: term.address, to: "menu" }) }
      : { label: "Send right-clicks to pane", icon: "terminal", act: () => run("terminal.right_click", { terminal: term.address, to: "program" }) }] : []),
    ...(parent ? [{ label: `Send back to ${parent.name || parent.address}`, icon: "terminal", act: () => run("terminal.park", { terminal: term.address }) }] : []),
    { label: "Close pane", icon: "x", sep: true, inTab: true, act: () => closePane(pane), keys: shortcut(["hots-tabs.close-pane", "pane.close"]) },
  ].filter((row) => tabbed || !row.inTab);
}

export default class Pane extends View {
  init(_props, cx) {
    this.hovered = false;
    this.copied = false;
    // A hero card's sticky note popup: props { sticky: <terminal address> }.
    if (props()?.sticky) return initSticky(this);
    // The terminal's right-click menu: props { tab: "pane", target: { pane, terminal }, overlay }.
    if (props()?.target) {
      this.at = 0;
      this.handle = cx.focus_handle();
      this.handle.focus();
      return;
    }
  }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  // --- the header ---

  button(t, id, icon, tip, action) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        action();
      })
      .child(svg(`mods/hots-pane/${icon}.svg`).size(14));
  }

  copyId(cx, id) {
    cx.write_to_clipboard(id.copied);
    this.copied = true;
    cx.notify();
    this.copiedTimer?.cancel();
    this.copiedTimer = cx.timer.after(1200, (cx) => { this.copied = false; this.copiedTimer = null; cx.notify(); });
  }

  render(cx) {
    if (props()?.sticky) return stickyView(this);
    if (props()?.card) return menuView(this, cardRows(props().target), null);
    if (props()?.target) return menuView(this, menuRows(props().target), inTab(props().target) ? "pane" : null);
    const t = theme();
    const p = this.me();
    if (!p) return div();
    const given = givenName(p);
    const fallback = fallbackName(p);
    const name = given || fallback;
    const id = paneId(p);
    const pic = icon(p.program, 14, t.dim);
    const font = settings().font_family ?? "JetBrains Mono";
    const st = p.status;
    const pane = p.pane;
    // A header the layout puts below its pane draws its divider above itself.
    const bottom = paneFrame(layout())?.header?.position === "bottom";
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(10)
      .gap(8)
      .items_center()
      .bg(t.background)
      .when(bottom, (el) => el.border_t(1))
      .when(!bottom, (el) => el.border_b(1))
      .border_color(t.border)
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div()
        .id(`ph-name-${pane}`)
        .flex_none()
        .truncate()
        .max_w(260)
        .font_medium()
        .text_color(t.foreground)
        .tooltip(given ? `${given} · ${fallback} · double-click to rename` : "Double-click to name this pane")
        .on_click((e, cx) => { if (e.click_count === 2) { cx.stop_propagation(); run("pane.rename", { pane }); } })
        .child(name))
      .child(div()
        .id(`ph-id-${pane}`)
        .flex_none()
        .h(18)
        .px(5)
        .flex()
        .items_center()
        .rounded(4)
        .bg(this.copied ? t.accent + "26" : t.hover)
        .font_family(font)
        .text_size(10.5)
        .text_color(this.copied ? t.accent : t.dim)
        .hover((s) => s.text_color(t.foreground))
        .tooltip(`${id.copied} · double-click to copy`)
        .on_click((e, cx) => { if (e.click_count === 2) { cx.stop_propagation(); this.copyId(cx, id); } })
        .child(this.copied ? "copied" : id.shown))
      .child(div().flex_1().truncate().text_color(t.dim).child(folder(p.cwd, home())))
      // The hover buttons come before the status, so it stays where it is when the pointer enters.
      .when(this.hovered, el => el
        .child(this.button(t, `ph-n-${pane}`, "rename", "Rename", () => run("pane.rename", { pane })))
        .child(this.button(t, `ph-r-${pane}`, "split-right", "Split right", () => run("pane.split", { direction: "right", pane })))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "Split down", () => run("pane.split", { direction: "down", pane })))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", p.zoomed ? "Unzoom" : "Zoom", () => run("pane.zoom", { pane })))
        .child(this.button(t, `ph-x-${pane}`, "close", "Close", () => closePane(pane))))
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().rounded(4).bg(t.done)));
  }
}
