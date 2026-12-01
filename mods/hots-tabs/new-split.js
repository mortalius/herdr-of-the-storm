// The tab bar's split "new" button: the main part starts the chosen item in the shown space,
// the chevron opens this mod again as a popup (props { newMenu: true }) listing the items;
// picking one starts it and makes it the chosen item.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { spaces, run, openOverlay, closeOverlay, theme, shared, setShared, props } from "herdr";

const CHOSEN = "hots-tabs.new-choice";

// `argv` runs in the space machine's interactive shell, so `claude` resolves as typed there.
// Without `folder`, Herdr starts the tab in the focused terminal's folder.
export const CHOICES = [
  { key: "claude", label: "Claude Code", icon: "icons/claude.svg", tint: false, argv: ["claude"] },
  { key: "terminal", label: "Terminal", icon: "icons/shell.svg", tint: true, argv: null },
];

export const chosen = () => CHOICES.find((c) => c.key === shared(CHOSEN)) ?? CHOICES[0];

export function launch(choice) {
  const space = spaces().find((s) => s.active)?.id;
  run("tab.new", choice.argv ? { name: choice.label, space, argv: choice.argv } : { space });
}

const ROW = 31, PAD = 5;
export const MENU_HEIGHT = PAD * 2 + CHOICES.length * ROW;

const glyph = (c, t, size = 14) => c.tint ? svg(c.icon).size(size).text_color(t.muted) : image(c.icon).size(size);

export function splitButton(t, stop) {
  const c = chosen();
  const part = (id) => h_flex().id(id).h(26).items_center().flex_none().text_color(t.dim)
    .hover((s) => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", stop);
  return h_flex().id("tab-new-split").h(26).flex_none().items_center().rounded(6).overflow_hidden()
    .child(part("tab-new").px(7).gap(5).tooltip(`New ${c.label}`)
      .on_click(() => launch(chosen()))
      .child(div().child("+")).child(glyph(c, t)))
    .child(div().w(1).h(14).bg(t.border))
    .child(part("tab-new-more").w(18).justify_center().tooltip("Choose what + starts")
      .on_click(() => openOverlay({ mod: "hots-tabs", kind: "popup", width: 200, height: MENU_HEIGHT, props: { newMenu: true } }))
      .child(svg("mods/workspace-chrome/chevron-down.svg").size(12)));
}

// ↑/↓ move, Enter starts, Esc closes. `view.at` is the highlighted row.
export function newMenuView(view) {
  const t = theme(), current = chosen().key;
  const pick = (c) => { setShared(CHOSEN, c.key); closeOverlay(props().overlay); launch(c); };
  return v_flex().id("new-menu").track_focus(view.handle).w_full().p(PAD).bg(t.popover).text_size(12.8)
    .on_key_down((e, cx) => {
      if (e.key === "escape") return closeOverlay(props().overlay);
      if (e.key === "down") view.at = (view.at + 1) % CHOICES.length;
      else if (e.key === "up") view.at = (view.at + CHOICES.length - 1) % CHOICES.length;
      else if (e.key === "enter") return pick(CHOICES[view.at]);
      else return;
      cx.notify();
    })
    .children(CHOICES.map((c, i) => h_flex().id(`new-${c.key}`).h(ROW).px(8).gap(9).rounded(7).items_center()
      .text_color(t.foreground).when(i === view.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
      .on_click(() => pick(c))
      .child(glyph(c, t))
      .child(div().flex_1().child(c.label))
      .child(div().size(14).flex_none().when(c.key === current,
        (el) => el.child(svg("mods/workspace-chrome/check.svg").size(14).text_color(t.accent))))));
}
