// Group notes: one free text per space (a group in the sidebar), shared by every tab, terminal and agent
// in it. The right sidebar's Notes tab (layout stack `right`, child `notes`, beside `pins`); the tab bar's
// Notes button is in hots-tabs. Stored as <home>/notes/<space id>.md, plain text: an empty note removes its file.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { theme, spaces, focused, appHome, notify, checking } from "herdr";
import * as fs from "fs/promises";

const dir = () => `${appHome()}/notes`;
// Remote space ids carry a machine prefix (`<machine>/…`).
const file = (id) => `${dir()}/${encodeURIComponent(id)}.md`;

// The space the window shows.
function shownSpace() {
  const f = focused(), list = spaces();
  const space = list.find((s) => s.id === f?.space) ?? list.find((s) => s.active);
  return space ? { id: space.id, name: space.name } : null;
}

async function load(id) {
  try { return await fs.readFile(file(id), "utf8"); } catch { return ""; }
}

async function save(id, text) {
  if (text.trim()) {
    await fs.mkdir(dir(), { recursive: true });
    await fs.writeFile(file(id), text);
  } else if (await fs.exists(file(id))) {
    await fs.unlink(file(id));
  }
}

export default class TabNotes extends View {
  init(_props, cx) {
    if (checking()) return;
    this.space = null;
    // What the file holds for this.space; null while it loads.
    this.saved = null;
    this.area = TextareaState.new({ placeholder: "Notes for this group…" });
    this.area.set_soft_wrap(true);
    this.area.on("change", (_e, cx) => cx.notify());
    this.area.on("blur", (_e, cx) => this.flush(cx));
    cx.timer.every(1000, (cx) => this.flush(cx));
  }

  flush(cx) {
    if (!this.space || this.saved === null) return;
    const id = this.space, text = this.area.value();
    if (text === this.saved) return;
    this.saved = text;
    cx.spawn(async (cx) => {
      try { await save(id, text); } catch (e) { notify({ title: "Could not save the note", body: String(e), level: "error" }); }
      cx.notify();
    });
  }

  switchTo(id, cx) {
    this.flush(cx);
    this.space = id;
    this.saved = null;
    this.area.set_value("");
    if (!id) return;
    cx.spawn(async (cx) => {
      const text = await load(id);
      if (this.space !== id) return;
      this.area.set_value(text);
      this.saved = text;
      cx.notify();
    });
  }

  render(cx) {
    const t = theme();
    if (checking()) return div();
    const shown = shownSpace();
    if ((shown?.id ?? null) !== this.space) this.switchTo(shown?.id ?? null, cx);
    const unsaved = this.saved !== null && this.area.value() !== this.saved;
    return v_flex().size_full().min_h(0).bg(t.chrome).border_l(1).border_color(t.border).text_size(12.8)
      .child(h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(svg("mods/workspace-chrome/square-pen.svg").size(14).flex_none().text_color(t.muted))
        .child(div().flex_none().text_color(t.foreground).child("Notes"))
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim)
          .child(shown?.name ?? ""))
        .when(unsaved, (el) => el.child(div().size(6).flex_none().rounded(3).bg(t.dim))))
      .child(shown
        ? div().id("note").flex_1().min_h(0).p(10).cursor_text()
          .on_mouse_down("left", (_e, cx) => { this.area.focus(); cx.stop_propagation(); })
          .on_key_down((e, cx) => { if (e.key === "escape") { this.area.blur(); cx.stop_propagation(); } })
          .child(Textarea.new(this.area).size_full().text_size(13).text_color(t.foreground))
        : div().p(16).text_color(t.dim).child("No space is shown."));
  }
}
