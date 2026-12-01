// Herdr of the Storm: every terminal row of the sidebar as a Heroes of the Storm style hero card.
// A terminal gets a random hero the first time it shows, kept by its address in localStorage, so the hero survives
// redraws, Herdr restarts and a session resumed after a lost terminal; live terminals don't share one while free
// heroes remain. Portraits: mods/hots-sidebar/heroes/<id>.png, the square tiles of heroesofthestorm.fandom.com/wiki/Hero.
// The status is a chip in its color and lights the card: a light runs along its edges while working (blue),
// blocked (red, faster) and done (gold, slow).
// #agent-guidance: always update in sync with mods/hots-status/main.js (publishes CARDS)
import { div, image, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared, terminals } from "herdr";
import { TEXT } from "./ui.js";

// {"<machine>/<terminal>": {used, size, model, cost}}: the Claude Code session in each terminal.
export const CARDS = "claude-cards";
export const CARD_MID = 30; // the tree rail's elbow: half the card's height with its margins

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
const BLUE = "#4f9dff";
const FOCUS = "#b98cff"; // the shown card: arcane violet, none of the status colors // working: fixed, the theme's `working` (gold in atom-one-dark) reads like done

let picks = null;
function heroFor(address) {
  if (!picks) {
    try { picks = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { picks = {}; }
  }
  const known = HEROES.find((h) => h[0] === picks[address]);
  if (known) return known;
  const live = new Set(terminals().map((x) => x.address));
  const taken = new Set(Object.entries(picks).filter(([a]) => live.has(a)).map(([, id]) => id));
  const free = HEROES.filter((h) => !taken.has(h[0]));
  const pool = free.length ? free : HEROES;
  const hero = pool[Math.floor(Math.random() * pool.length)];
  picks[address] = hero[0];
  // Ended terminals keep their pick (an address can come back); only a long list is trimmed to the live ones.
  if (Object.keys(picks).length > 400) picks = Object.fromEntries(Object.entries(picks).filter(([a]) => live.has(a)));
  try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch {}
  return hero;
}

const RECT = () => PathBuilder.fill().move_to("0%", "0%").line_to("100%", "0%").line_to("100%", "100%").line_to("0%", "100%").close().build();
// A layer filling its (relative) parent with a gradient.
const fill = (from, to, angle = 90) =>
  window.paint_path(RECT(), Background.linear_gradient(angle, from, to)).absolute().top(0).left(0).size_full();

const tone = (status, t) => ({ working: BLUE, blocked: t.blocked, done: GOLD })[status] ?? null;

// A soft light running along one edge of the card, there and back.
function sweep(color, edge, period, reverse) {
  const w = 110, far = 300;
  const half = (a, b) => div().relative().w(w / 2).h_full().child(fill(a, b));
  return h_flex().absolute()[edge](0).left(-w).h(1.5).w(w)
    .loop("left", { from: reverse ? far : -w, to: reverse ? -w : far, period, easing: "ease-in-out" })
    .child(half(color + "00", color)).child(half(color, color + "00"));
}

const human = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

// The status as a text chip in its color; a terminal without an agent has none.
const CHIP = { working: "WORKING", blocked: "NEEDS YOU", done: "DONE", idle: "IDLE" };
function chip(status, t) {
  const label = CHIP[status];
  if (!label) return null;
  const c = status === "idle" ? (t.idle ?? t.dim) : tone(status, t) ?? t.dim;
  return div().flex_none().h(16).px(5).rounded(4).flex().items_center().border_1()
    .border_color(c + (status === "idle" ? "40" : "70")).bg(c + (status === "idle" ? "12" : "24"))
    .text_size(9.5).font_bold().text_color(c).child(label);
}

// Context use as text: the percent stands out (yellow over 350k tokens, red over 500k), the cost stays quiet.
function context(stats, t) {
  const pct = stats.size ? Math.min(100, Math.round((stats.used / stats.size) * 100)) : 0;
  const hot = stats.used > 500000 ? t.ansi1 : stats.used > 350000 ? t.ansi3 : t.foreground;
  return h_flex().gap(4).items_center().min_w(0)
    .child(div().flex_none().text_size(TEXT.caption).font_bold().text_color(hot).child(`${pct}%`))
    .child(div().flex_none().text_size(TEXT.badge).text_color(t.muted).child("ctx"))
    .when(Boolean(stats.size), (el) => el.child(div().min_w(0).truncate().text_size(TEXT.badge).text_color(t.muted).child(`${human(stats.used)}/${human(stats.size)}`)))
    .when(Boolean(stats.cost), (el) => el.child(div().flex_none().text_size(TEXT.badge).text_color(t.dim).child(`· ${stats.cost}`)));
}

// o: {t, id, address, name, sub (after the hero's name), right (elements after the name), time (last activity), status, focused,
//     dim (an idle agent nobody looks at), line (the third line when there is no Claude session), onClick, onHover}
export function heroCard(o) {
  const { t } = o;
  const [heroId, heroName] = heroFor(o.address);
  const c = tone(o.status, t);
  const stats = shared(CARDS)?.[o.address];
  const sub = [stats?.model, o.sub].filter(Boolean).join(" · ");
  const third = stats ? context(stats, t) : o.line;
  const status = chip(o.status, t);
  const portrait = div().relative().size(44).flex_none().rounded(6).border(1.5).bg("#0b0d12")
    .border_color(o.focused ? FOCUS : c ?? GOLD + "80")
    .child(image(`mods/hots-sidebar/heroes/${heroId}.png`).size(41).rounded(5).when(o.dim, (el) => el.opacity(0.7)))
    .when(Boolean(c), (el) => el.child(div().absolute().right(-2).bottom(-2).size(10).rounded_full().border(1.5).border_color(t.chrome).bg(c)
      .when(o.status !== "done", (g) => g.loop("opacity", { from: 0.35, to: 1, period: o.status === "blocked" ? 700 : 1400 }))));
  // The shown card: a thicker violet frame and violet light from the portrait's side.
  const card = div().id(o.id).relative().overflow_hidden().flex_none().my(2).rounded(8).cursor_pointer()
    .when(o.focused, (el) => el.border(2).border_color(FOCUS).bg(t.selected))
    .when(!o.focused, (el) => el.border_1().border_color(c ? c + "70" : t.border).bg(t.background)
      .hover((s) => s.border_color(FOCUS + "90")))
    // Warm light from the portrait's side, the status color when there is one.
    .child(fill(o.focused ? FOCUS + "30" : (c ?? GOLD) + (c ? "2a" : "14"), (o.focused ? FOCUS : c ?? GOLD) + "00"))
    .when(Boolean(c), (el) => {
      const period = o.status === "blocked" ? 1800 : o.status === "done" ? 7000 : 4200;
      return el.child(sweep(c, "top", period, false)).child(sweep(c, "bottom", period, true));
    })
    .child(h_flex().relative().p(6).gap(9).items_center()
      .child(portrait)
      .child(v_flex().flex_1().min_w(0).gap(3)
        .child(h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).truncate().text_size(TEXT.body).font_medium().text_color(o.dim ? t.muted : t.foreground).child(o.name))
          .children(o.right ?? [])
          .when(Boolean(status), (el) => el.child(status)))
        .child(h_flex().gap(5).items_center().min_w(0)
          .child(div().flex_none().text_size(TEXT.badge).font_bold().text_color(GOLD).child(heroName))
          .when(Boolean(sub), (el) => el.child(div().flex_1().min_w(0).truncate().text_size(TEXT.badge).text_color(t.dim).child(sub))))
        .when(Boolean(third || o.time), (el) => el.child(h_flex().gap(6).items_center().min_w(0)
          .child(div().flex_1().min_w(0).child(third ?? div()))
          .when(Boolean(o.time), (r) => r.child(div().flex_none().text_size(TEXT.badge).text_color(t.dim).child(o.time)))))));
  if (o.onClick) card.on_click(o.onClick);
  if (o.onHover) card.on_hover(o.onHover);
  return card;
}
