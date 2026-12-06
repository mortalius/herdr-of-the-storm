// Herdr of the Storm: the popup a hero card's "Sticky note…" opens (props { sticky: <terminal address> }):
// a ready note, or your own text in a color of your choice. hots-sidebar's views/sticky.js draws it.
// #agent-guidance: always update in sync with mods/hots-sidebar/views/sticky.js (NOTES, the note's fields, PALETTE's names)
import { div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { theme, shared, setShared, props, closeOverlay } from "herdr";

export const NOTES = "hots-sidebar.notes"; // {address: {text, color, tilt, at}}
export const MAX = 14;
// The paper of each color, as views/sticky.js draws it, and its ink.
const COLORS = {
  yellow: ["#ffd84d", "#3d2c00"], blue: ["#8cc8ff", "#0b2a4a"], orange: ["#ffae5c", "#4a2200"],
  green: ["#8fe3a0", "#0f3a1c"], purple: ["#c9a3ff", "#2a1050"], red: ["#ff7a7a", "#4a0808"], pink: ["#ff8fc1", "#4a0f2c"],
};
const PRESETS = [["RESEARCH", "yellow"], ["REVIEW", "blue"], ["WAIT", "orange"], ["TODO", "green"], ["IDEA", "purple"], ["BUG", "red"], ["PROD", "pink"]];

// A random tilt, 3° to 9° either way: never level, so it reads as slapped on by hand.
const tilt = () => Math.round((3 + Math.random() * 6) * 2) / 2 * (Math.random() < 0.5 ? -1 : 1);

export function stick(address, text, color) {
  const clean = [...text.trim()].slice(0, MAX).join("");
  if (!clean) return;
  setShared(NOTES, { ...(shared(NOTES) ?? {}), [address]: { text: clean, color, tilt: tilt(), at: Date.now() } });
}

export function unstick(address) {
  const all = { ...(shared(NOTES) ?? {}) };
  delete all[address];
  setShared(NOTES, all);
}

export const noteOf = (address) => shared(NOTES)?.[address] ?? null;

export function initSticky(view) {
  view.color = noteOf(props().sticky)?.color ?? "yellow";
  view.input = InputState.new({ placeholder: `Your text, up to ${MAX}` });
  view.input.on("submit", () => view.submit());
  view.input.focus();
  view.submit = () => {
    const text = view.input.value();
    if (!text.trim()) return;
    stick(props().sticky, text, view.color);
    closeOverlay(props().overlay);
  };
}

export function stickyView(view) {
  const t = theme(), address = props().sticky, had = noteOf(address);
  const chip = ([text, color]) => {
    const [paper, ink] = COLORS[color];
    return div().id(`preset-${text}`).px(8).h(24).flex().items_center().rounded(4).cursor_pointer()
      .bg(paper).border_1().border_color(ink + "80").text_size(11.5).font_bold().text_color(ink)
      .hover((s) => s.border_color(ink))
      .on_click(() => { stick(address, text, color); closeOverlay(props().overlay); })
      .child(text);
  };
  const dot = (color) => div().id(`color-${color}`).size(18).flex_none().rounded_full().cursor_pointer()
    .bg(COLORS[color][0]).border(2).border_color(view.color === color ? t.foreground : "#00000000")
    .on_click((_e, cx) => { view.color = color; cx.notify(); });
  const button = (id, label, act, strong) => div().id(id).px(10).h(26).flex().items_center().rounded(6).cursor_pointer()
    .bg(strong ? t.accent : t.hover).text_color(strong ? t.background : t.foreground).hover((s) => s.opacity(0.85))
    .on_click(act).child(label);
  return v_flex().id("sticky").size_full().min_h(0).p(10).gap(10).bg(t.popover).text_size(12.8)
    .on_key_down((e) => { if (e.key === "escape") closeOverlay(props().overlay); })
    .child(div().text_color(t.foreground).child("Sticky note"))
    .child(h_flex().flex_wrap().gap(6).children(PRESETS.map(chip)))
    .child(div().h(1).bg(t.border))
    .child(h_flex().h(28).px(8).items_center().rounded(6).bg(t.background).border_1().border_color(t.border)
      .child(Input.new(view.input).flex_1().h_full().text_size(12).text_color(t.foreground)))
    .child(h_flex().gap(6).items_center()
      .children(Object.keys(COLORS).map(dot))
      .child(div().flex_1())
      .child(button("stick", "Stick", () => view.submit(), true)))
    .when(Boolean(had), (el) => el.child(h_flex().items_center().gap(6)
      .child(div().flex_1().truncate().text_size(11.5).text_color(t.dim).child(`On the card: ${had.text}`))
      .child(button("unstick", "Remove", () => { unstick(address); closeOverlay(props().overlay); }, false))));
}
