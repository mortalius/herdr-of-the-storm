// Herdr of the Storm: every terminal row of the sidebar as a Heroes of the Storm style hero card.
// A terminal gets a random hero the first time it shows, kept by its address in shared (HEROES_KEY), so the hero survives
// redraws, Herdr restarts and a session resumed after a lost terminal; live terminals don't share one while free
// heroes remain. Portraits: mods/hots-sidebar/heroes/<id>.png, the square tiles of heroesofthestorm.fandom.com/wiki/Hero.
// The status is a chip in its color and lights the card: a light runs along its edges while working (blue),
// blocked (red, faster) and done (gold, slow).
// #agent-guidance: always update in sync with mods/hots-status/main.js (publishes CARDS)
import { div, image, svg, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, setShared, terminals, openOverlay } from "herdr";
import { TEXT } from "./ui.js";
import { stickyNote, NOTES } from "./sticky.js";

// {"<machine>/<terminal>": {used, size, model, cost}}: the Claude Code session in each terminal.
export const CARDS = "claude-cards";
export const CARD_MID = 30; // the tree rail's elbow: half the card's height with its margins
export const PIN_MID = 24; // the same for pinCard: my(2) + h(44) / 2

const HEROES = [
  ["abathur", "ABATHUR"], ["alarak", "ALARAK"], ["alexstrasza", "ALEXSTRASZA"], ["ana", "ANA"], ["anduin", "ANDUIN"],
  ["anub-arak", "ANUB'ARAK"], ["artanis", "ARTANIS"], ["arthas", "ARTHAS"], ["auriel", "AURIEL"],
  ["azmodan", "AZMODAN"], ["blaze", "BLAZE"], ["brightwing", "BRIGHTWING"], ["cassia", "CASSIA"], ["chen", "CHEN"],
  ["cho", "CHO"], ["chromie", "CHROMIE"], ["d-va", "D.VA"], ["deathwing", "DEATHWING"], ["deckard", "DECKARD"],
  ["dehaka", "DEHAKA"], ["diablo", "DIABLO"], ["e-t-c", "E.T.C."], ["falstad", "FALSTAD"], ["fenix", "FENIX"],
  ["gall", "GALL"], ["garrosh", "GARROSH"], ["gazlowe", "GAZLOWE"], ["genji", "GENJI"], ["greymane", "GREYMANE"],
  ["gul-dan", "GUL'DAN"], ["hanzo", "HANZO"], ["hogger", "HOGGER"], ["illidan", "ILLIDAN"], ["imperius", "IMPERIUS"],
  ["jaina", "JAINA"], ["johanna", "JOHANNA"], ["junkrat", "JUNKRAT"], ["kael-thas", "KAEL'THAS"],
  ["kel-thuzad", "KEL'THUZAD"], ["kerrigan", "KERRIGAN"], ["kharazim", "KHARAZIM"], ["leoric", "LEORIC"],
  ["li-li", "LI LI"], ["li-ming", "LI-MING"], ["lt-morales", "LT. MORALES"], ["lunara", "LUNARA"],
  ["lucio", "LÚCIO"], ["maiev", "MAIEV"], ["mal-ganis", "MAL'GANIS"], ["malfurion", "MALFURION"],
  ["malthael", "MALTHAEL"], ["medivh", "MEDIVH"], ["mei", "MEI"], ["mekkatorque", "MEKKATORQUE"],
  ["mephisto", "MEPHISTO"], ["muradin", "MURADIN"], ["murky", "MURKY"], ["nazeebo", "NAZEEBO"], ["nova", "NOVA"],
  ["orphea", "ORPHEA"], ["probius", "PROBIUS"], ["qhira", "QHIRA"], ["ragnaros", "RAGNAROS"], ["raynor", "RAYNOR"],
  ["rehgar", "REHGAR"], ["rexxar", "REXXAR"], ["samuro", "SAMURO"], ["sgt-hammer", "SGT. HAMMER"],
  ["sonya", "SONYA"], ["stitches", "STITCHES"], ["stukov", "STUKOV"], ["sylvanas", "SYLVANAS"],
  ["tassadar", "TASSADAR"], ["the-butcher", "THE BUTCHER"], ["the-lost-vikings", "THE LOST VIKINGS"],
  ["thrall", "THRALL"], ["tracer", "TRACER"], ["tychus", "TYCHUS"], ["tyrael", "TYRAEL"], ["tyrande", "TYRANDE"],
  ["uther", "UTHER"], ["valeera", "VALEERA"], ["valla", "VALLA"], ["varian", "VARIAN"], ["warfield", "WARFIELD"],
  ["whitemane", "WHITEMANE"], ["xul", "XUL"], ["yrel", "YREL"], ["zagara", "ZAGARA"], ["zarya", "ZARYA"],
  ["zeratul", "ZERATUL"], ["zul-jin", "ZUL'JIN"],
];
const KEY = "agent-heroes";
const GOLD = "#d4ad5c";
const GOLD_BRIGHT = "#f2c96b"; // an MVP card's frame, badge and hero name
const BLUE = "#4f9dff";
const FOCUS = "#b98cff"; // the shown card: arcane violet, none of the status colors // working: fixed, the theme's `working` (gold in atom-one-dark) reads like done
const FOCUS_HOT = "#d4b2ff"; // the shown card's frame: FOCUS lifted, so it reads at a glance

// The picks live in shared, not localStorage (that is per mod and props), so the card menu in hots-pane can reroll
// a hero: it writes "-<id>", and the next render picks another hero than <id>.
// #agent-guidance: always update in sync with mods/hots-pane/main.js (cardRows: MVP this tab, Reroll hero)
export const HEROES_KEY = "hots-sidebar.heroes"; // {address: heroId | "-<heroId>"}
// {address: true}: MVP cards. The key keeps the feature's first name, Spotlight, so marks made then survive.
export const MVP = "hots-sidebar.spotlight";

// Picks changed during a render, written to shared once the render is over (setting shared re-renders every mod).
let pending = null;
function save(picks) {
  if (pending) return;
  pending = picks;
  Promise.resolve().then(() => { setShared(HEROES_KEY, pending); pending = null; });
}
function loadPicks() {
  if (pending) return pending;
  const s = shared(HEROES_KEY);
  if (s) return { ...s };
  // First run after the move from localStorage: carry the old picks over.
  let old = {};
  try { old = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
  save(old);
  return old;
}

function heroFor(address) {
  const picks = loadPicks();
  const cur = picks[address];
  const known = HEROES.find((h) => h[0] === cur);
  if (known) return known;
  const not = typeof cur === "string" && cur.startsWith("-") ? cur.slice(1) : null;
  const live = new Set(terminals().map((x) => x.address));
  const taken = new Set(Object.entries(picks).filter(([a, id]) => live.has(a) && !String(id).startsWith("-")).map(([, id]) => id));
  const others = HEROES.filter((h) => h[0] !== not);
  const free = others.filter((h) => !taken.has(h[0]));
  const pool = free.length ? free : others;
  const hero = pool[Math.floor(Math.random() * pool.length)];
  picks[address] = hero[0];
  // Ended terminals keep their pick (an address can come back); only a long list is trimmed to the live ones.
  save(Object.keys(picks).length > 400 ? Object.fromEntries(Object.entries(picks).filter(([a]) => live.has(a))) : picks);
  return hero;
}

const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
// A layer filling its (relative) parent with a gradient.
const fill = (from, to, angle = 90) =>
  window.paint_path(RECT(), Background.linear_gradient(angle, from, to)).absolute().top(0).left(0).size_full();

const tone = (status, t) => ({ working: BLUE, blocked: t.blocked, done: GOLD })[status] ?? null;

// A soft light running along one edge of the card, there and back.
function sweep(color, edge, period, reverse, h = 1.5) {
  const w = 110, far = 300;
  const half = (a, b) => div().relative().w(w / 2).h_full().child(fill(a, b));
  return h_flex().absolute()[edge](0).left(-w).h(h).w(w)
    .loop("left", { from: reverse ? far : -w, to: reverse ? -w : far, period, easing: "ease-in-out" })
    .child(half(color + "00", color)).child(half(color, color + "00"));
}

// The shown card's light: violet across the whole card, breathing slowly. pinCard has it too.
const focusGlow = (el) => el.child(fill(FOCUS + "5c", FOCUS + "1c"))
  .child(div().absolute().top(0).left(0).size_full().bg(FOCUS + "26")
    .loop("opacity", { from: 0.15, to: 1, period: 2600, easing: "ease-in-out" }));
// The edge of a lit plate: a thin inner frame and a highlight along the top.
const rim = (color) => [
  div().absolute().top(1).left(1).right(1).bottom(1).rounded(6).border_1().border_color(color),
  div().absolute().top(0).left(10).right(10).h(1).bg("#ffffff59"),
];
// An MVP's sheen: a band of light crossing the card; it starts far off the left edge, so the passes are spaced.
function sheen() {
  const w = 70, light = "#fff3c8";
  const half = (a, b) => div().relative().w(w / 2).h_full().child(fill(a, b));
  return h_flex().absolute().top(0).bottom(0).left(-w).w(w)
    .loop("left", { from: -w - 160, to: 340, period: 4600, easing: "ease-in-out" })
    .child(half(light + "00", light + "45")).child(half(light + "45", light + "00"));
}

const human = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

// The status as a text chip in its color; a terminal without an agent has none.
const CHIP = { working: "WORKING", blocked: "NEEDS YOU", done: "DONE", idle: "IDLE" };
// The status as a plate in the game's style: a vertical gradient of the status color under a bright frame,
// a highlight along its top edge and a glyph: working spins, needs-you pulses (the whole plate glows with
// it), done is a check, idle a hollow ring on a dim plate.
function chip(status, t) {
  const label = CHIP[status];
  if (!label) return null;
  const idle = status === "idle";
  const c = idle ? (t.idle ?? t.dim) : tone(status, t) ?? t.dim;
  const glyph = status === "working"
    ? svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(c).spin(900)
    : status === "done"
      ? svg("mods/workspace-chrome/check.svg").size(10).flex_none().text_color(c)
      : status === "blocked"
        ? div().size(6).flex_none().rounded_full().bg(c).loop("opacity", { from: 0.3, to: 1, period: 700 })
        : div().size(6).flex_none().rounded_full().border(1.5).border_color(c);
  return h_flex().flex_none().relative().overflow_hidden().h(20).pl(6).pr(7).gap(5).items_center().rounded(5)
    .border_1().border_color(c + (idle ? "50" : "c0")).bg(t.background)
    .child(fill(c + (idle ? "26" : "4a"), c + (idle ? "0a" : "16"), 180))
    .when(status === "blocked", (el) => el.child(div().absolute().top(0).left(0).size_full().bg(c + "30")
      .loop("opacity", { from: 0, to: 1, period: 1400 })))
    .child(div().absolute().top(0).left(2).right(2).h(1).bg("#ffffff" + (idle ? "14" : "33")))
    .child(glyph)
    .child(div().text_size(10.5).font_bold().text_color(c).child(label));
}

// Parts of a line with small dots between them; empty parts are skipped.
function dotted(parts, t) {
  const row = h_flex().gap(5).items_center().min_w(0);
  parts.filter(Boolean).forEach((p, i) => {
    if (i) row.child(div().flex_none().size(3).rounded_full().bg(t.dim));
    row.child(p);
  });
  return row;
}
const quiet = (text, color) => div().flex_none().text_size(TEXT.caption).text_color(color).child(text);

// Context use in percent: yellow from 35%, red and pulsing from 50%.
function percent(stats, t) {
  const pct = stats.size ? Math.min(100, Math.round((stats.used / stats.size) * 100)) : 0;
  const hot = pct >= 50 ? t.ansi1 : pct >= 35 ? t.ansi3 : t.foreground;
  return div().flex_none().text_size(TEXT.small).font_bold().text_color(hot).child(`${pct}%`)
    .when(pct >= 50, (el) => el.loop("opacity", { from: 0.4, to: 1, period: 1200 }));
}

// o: {t, id, address, name, sub (second line, after the model), right (elements after the name), time (last activity), status, focused,
//     dim (an idle agent nobody looks at), line (the third line when there is no Claude session), pane (enables the
//     right-click menu), onClick, onHover}
export function heroCard(o) {
  const { t } = o;
  const [heroId, heroName] = heroFor(o.address);
  const c = tone(o.status, t);
  const stats = shared(CARDS)?.[o.address];
  const sub = [stats?.model, o.sub].filter(Boolean).join(" · ");
  // MVP (the card menu's toggle): gold whatever the status - a 2px bright frame, gold light across the whole card,
  // an MVP badge on the portrait - and never dimmed. The status keeps its chip, dot and sweep.
  const mvp = Boolean(shared(MVP)?.[o.address]);
  // Quiet text one step brighter on a lit card: the gold or violet light behind it would swallow t.dim.
  const quietest = mvp || o.focused ? t.muted : t.dim;
  // Third line: time, cost and tokens on the left, the context percent at the right edge.
  const time = o.time ? quiet(o.time, quietest) : null;
  const third = stats
    ? dotted([time, stats.cost ? quiet(stats.cost, t.muted) : null,
        stats.size ? quiet(`${human(stats.used)}/${human(stats.size)}`, t.muted) : null], t)
    : (time || o.line) && dotted([time, o.line], t);
  const status = chip(o.status, t);
  const dim = o.dim && !mvp;
  const portrait = div().relative().size(44).flex_none().rounded(6).border(mvp ? 2 : 1.5).bg("#0b0d12")
    .border_color(o.focused ? FOCUS_HOT : mvp ? GOLD_BRIGHT : c ?? GOLD + "80")
    .child(image(`mods/hots-sidebar/heroes/${heroId}.png`).size(mvp ? 40 : 41).rounded(5).when(dim, (el) => el.opacity(0.7)))
    .when(Boolean(c), (el) => el.child(div().absolute().right(-2).bottom(-2).size(10).rounded_full().border(1.5).border_color(t.chrome).bg(c)
      .when(o.status !== "done", (g) => g.loop("opacity", { from: 0.35, to: 1, period: o.status === "blocked" ? 700 : 1400 }))))
    .when(mvp, (el) => el.child(div().absolute().left(-3).top(-3).h(11).px(3).rounded(3).flex().items_center()
      .bg(GOLD_BRIGHT).text_size(7.5).font_bold().text_color("#1a1306").child("MVP")));
  // The shown card: a bright violet frame over violet light that breathes; an MVP's gold stays under the frame.
  const card = div().id(o.id).relative().overflow_hidden().flex_none().my(2).rounded(8).cursor_pointer()
    .when(o.focused, (el) => el.border(2).border_color(FOCUS_HOT).bg(t.selected))
    .when(!o.focused && !mvp, (el) => el.border_1().border_color(c ? c + "70" : t.border).bg(t.background)
      .hover((s) => s.border_color(FOCUS + "90")))
    .when(!o.focused && mvp, (el) => el.border(2).border_color(GOLD_BRIGHT).bg(t.background)
      .hover((s) => s.border_color(FOCUS)))
    // Light from the portrait's side: an MVP's bright gold with a sheen, the shown card's violet (both reach the
    // far edge), else the status color when there is one.
    .when(mvp, (el) => el.child(fill(GOLD_BRIGHT + "8c", GOLD + "2e")).child(sheen()))
    .when(!mvp && o.focused, focusGlow)
    .when(!mvp && !o.focused, (el) => el.child(fill((c ?? GOLD) + (c ? "2a" : "14"), (c ?? GOLD) + "00")))
    .when(mvp || o.focused, (el) => el.children(rim(mvp ? GOLD_BRIGHT + "8c" : FOCUS_HOT + "80")))
    .when(Boolean(c) || mvp, (el) => {
      const period = o.status === "blocked" ? 1800 : o.status === "working" ? 4200 : 5000;
      const color = c ?? GOLD_BRIGHT, h = mvp ? 2.5 : 1.5;
      return el.child(sweep(color, "top", period, false, h)).child(sweep(color, "bottom", period, true, h));
    })
    // Less padding at the bottom: the hero name's line box already leaves room under it.
    .child(h_flex().relative().pt(6).px(6).pb(2).gap(8)
      // The portrait with the hero's name under it.
      .child(v_flex().flex_none().w(54).gap(2).items_center()
        .child(portrait)
        .child(div().w_full().truncate().text_center().text_size(8.5).font_bold().text_color(mvp || o.focused ? GOLD_BRIGHT : GOLD).child(heroName)))
      .child(v_flex().flex_1().min_w(0).justify_between()
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).truncate().text_size(TEXT.body).font_medium().text_color(dim ? t.muted : t.foreground).child(o.name))
          .children(o.right ?? [])
          .when(Boolean(status), (el) => el.child(status)))
        .child(div().min_w(0).truncate().text_size(TEXT.caption).text_color(quietest).child(sub))
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).child(third || div()))
          .when(Boolean(stats), (r) => r.child(percent(stats, t))))));
  // The card menu is hots-pane's terminal menu with props `card`, in two groups: MVP this tab, Pin answer,
  // Sticky note… (and Remove note), Reroll hero; a line; Rename, Close. While Claude Code runs there, between
  // them a headed group: a line, "Claude Code", Fork session. Sized to its rows, the line and the heading
  // (hots-pane menu.js: PAD 5, ROW 31, LINE 9 = SEP_M 4 + SEP_H 1 + SEP_M 4, HEAD 28 = LINE + 3 + 14 + 2).
  // #agent-guidance: always update in sync with mods/hots-pane/main.js (cardRows, forkable)
  const menu = (_e, cx) => {
    cx.stop_propagation();
    const term = terminals().find((t) => t.address === o.address), card = shared(CARDS)?.[o.address];
    const fork = term?.program?.key === "claude" && Boolean(card?.session);
    const rows = 6 + (shared(NOTES)?.[o.address] ? 1 : 0) + (fork ? 1 : 0);
    openOverlay({ mod: "hots-pane", kind: "popup", width: 210, height: 2 * 5 + rows * 31 + 9 + (fork ? 28 : 0) + 4,
      props: { tab: "pane", target: { pane: o.pane, terminal: o.address }, card: true } });
  };
  const wire = (el) => {
    if (o.onClick) el.on_click(o.onClick);
    if (o.pane) el.on_mouse_down("right", menu);
    return el;
  };
  wire(card);
  if (o.onHover) card.on_hover(o.onHover);
  // A sticky note hangs over the card's left edge: the card clips (its light and sweeps), so the note
  // sits beside it in an unclipped wrapper, and passes clicks to the card's own actions.
  const note = stickyNote(o.address);
  return note ? v_flex().relative().flex_none().child(card).child(wire(note)) : card;
}

// A pinned answer's tab (hots-pins with props {tab: true}): a card like the Pins panel's, so it holds its
// own among the hero cards. Frame and fill follow the hero cards: lit violet when shown, else a faint gold.
// On hover a × closes the tab (o.onClose); a right click opens o.onMenu (hots-pins' card menu: Close tab, Remove pin).
// #agent-guidance: always update in sync with mods/hots-pins/main.js (renderPanel: the Pins panel's card; renderCardMenu)
export function pinCard(o) {
  const { t } = o;
  const stop = (_e, cx) => cx.stop_propagation();
  // #agent-guidance: always update in sync with PIN_MID (the card's height and margin)
  return h_flex().id(o.id).relative().overflow_hidden().flex_none().my(2).h(44).pl(14).pr(10).gap(9).items_center().rounded(8).cursor_pointer()
    .when(o.focused, (el) => focusGlow(el.border(2).border_color(FOCUS_HOT).bg(t.selected)).children(rim(FOCUS_HOT + "80")))
    .when(!o.focused, (el) => el.border_1().border_color(GOLD + "55").bg(t.raised).hover((s) => s.border_color(FOCUS + "90")))
    .child(div().absolute().left(5).top(9).bottom(9).w(3).rounded(2).bg(o.focused ? GOLD : GOLD + "99"))
    .child(svg("mods/workspace-chrome/pin.svg").size(15).flex_none().text_color(GOLD))
    .child(v_flex().flex_1().min_w(0).gap(1)
      .child(div().truncate().text_color(o.focused ? t.foreground : t.muted).child(o.name))
      .child(div().truncate().text_size(TEXT.caption).text_color(t.dim).child("Pinned answer")))
    .when(Boolean(o.hovered && o.onClose), (el) => el.child(div().id(`${o.id}-close`).size(20).flex_none().rounded(5).flex().items_center().justify_center()
      .hover((s) => s.bg(t.hover)).tooltip("Close tab").on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); o.onClose(); })
      .child(svg("mods/workspace-chrome/x.svg").size(13).flex_none().text_color(t.muted))))
    .when(Boolean(o.onHover), (el) => el.on_hover(o.onHover))
    .when(Boolean(o.onMenu), (el) => el.on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); o.onMenu(); }))
    .on_click(o.onClick);
}
