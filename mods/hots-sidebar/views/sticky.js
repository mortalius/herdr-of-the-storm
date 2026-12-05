// Herdr of the Storm: sticky notes on hero cards. hots-pane's card menu (Sticky note…) writes shared NOTES;
// this draws each as a cartoon sticky note slapped on the card's left side at its own tilt.
//
// gpui can't rotate an element, but image() draws a full-color SVG and an SVG can rotate anything: each
// note is an SVG file written once under data/hots-sidebar/notes/, named by a hash of its content, so a
// changed note is a new file (image() caches by path). A fresh install or a lost file is rewritten from
// NOTES on first sight.
// A note stuck in the last few seconds lands: drawn raised and clear once, then sprung down into place.
// gpui animates a target that changes between renders, and a mod's function has no timer, so the second
// render comes from a shared bump (REV) in a microtask, as hero-card.js saves its picks.
import { div, image } from "gpui-kit";
import { shared, setShared, appHome } from "herdr";
import * as fs from "fs/promises";

// #agent-guidance: always update in sync with mods/hots-pane/sticky.js (NOTES, the note's fields, COLORS' names)
export const NOTES = "hots-sidebar.notes"; // {address: {text, color, tilt, at}}
const REV = "hots-sidebar.notes-rev";
const DIR = "data/hots-sidebar/notes";

// [paper, its shade (the curl), ink]
const PALETTE = {
  yellow: ["#ffd84d", "#e9b425", "#3d2c00"],
  blue: ["#8cc8ff", "#5a9be0", "#0b2a4a"],
  orange: ["#ffae5c", "#e8842a", "#4a2200"],
  green: ["#8fe3a0", "#5cbf74", "#0f3a1c"],
  purple: ["#c9a3ff", "#9d70e6", "#2a1050"],
  red: ["#ff7a7a", "#e04848", "#4a0808"],
  pink: ["#ff8fc1", "#e0609e", "#4a0f2c"],
};

const NOTE_H = 25, CURL = 7, PAD = 8;
const FONT = "'Ink Free', 'Segoe Print', 'Comic Sans MS', 'Chalkboard SE', cursive";

const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function hash(s) {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return h.toString(36);
}

// The note's own width, from its text (Ink Free's bold capitals run about 7.4px at 13px), and the
// box its rotation and shadow need.
function geometry(note) {
  const w = Math.round(Math.min(112, Math.max(48, [...note.text].length * 7.4 + 20)));
  const r = (Math.abs(note.tilt) * Math.PI) / 180;
  return {
    w,
    W: Math.ceil(w * Math.cos(r) + NOTE_H * Math.sin(r)) + 2 * PAD,
    H: Math.ceil(NOTE_H * Math.cos(r) + w * Math.sin(r)) + 2 * PAD,
  };
}

// Flat paper with a dark outline, a highlight along the top, a folded bottom-right corner, a strip of
// tape with torn ends and a soft shadow.
function noteSvg(note, { w, W, H }) {
  const [paper, shade, ink] = PALETTE[note.color] ?? PALETTE.yellow;
  const h = NOTE_H, c = CURL;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="s" x="-30%" y="-40%" width="160%" height="190%"><feDropShadow dx="0.6" dy="1.8" stdDeviation="1.2" flood-color="#000" flood-opacity="0.55"/></filter></defs>
<g transform="translate(${W / 2} ${H / 2}) rotate(${note.tilt}) translate(${-w / 2} ${-h / 2})">
<path d="M0 0 H${w} V${h - c} L${w - c} ${h} H0 Z" fill="${paper}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round" filter="url(#s)"/>
<rect x="3" y="3.5" width="${w - 6}" height="3.4" rx="1.7" fill="#ffffff" opacity="0.4"/>
<path d="M${w - c} ${h} L${w} ${h - c} L${w - c + 1.2} ${h - c + 1.2} Z" fill="${shade}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
<g transform="rotate(${(-note.tilt * 0.6).toFixed(1)} ${w / 2} 0)"><rect x="${w / 2 - 11}" y="-4.5" width="22" height="9" fill="#f4ecd2" opacity="0.78" stroke="${ink}" stroke-opacity="0.35" stroke-width="0.8"/><path d="M${w / 2 - 11} -4.5 l1.5 2.2 -1.5 2.2 1.5 2.3 -1.5 2.3 M${w / 2 + 11} -4.5 l-1.5 2.2 1.5 2.2 -1.5 2.3 1.5 2.3" fill="none" stroke="${ink}" stroke-opacity="0.35" stroke-width="0.8"/></g>
<text x="${(w - c / 2) / 2}" y="${h / 2 + 4.6}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="bold" fill="${ink}">${esc(note.text)}</text>
</g></svg>`;
}

const files = new Map(); // path under the app home -> "writing" | "ready"
const landed = new Set(), landing = new Set();
let bumping = false;
function bump() {
  if (bumping) return;
  bumping = true;
  Promise.resolve().then(() => { bumping = false; setShared(REV, ((shared(REV) ?? 0) + 1) % 1e6); });
}

/** The note on the terminal at `address`, as an absolute element for the card's wrapper, or null (none,
 *  or its file is still being written: it shows on the bump that follows). Its center sits over the
 *  portrait's column, 15px above the card's bottom. */
export function stickyNote(address) {
  const note = shared(NOTES)?.[address];
  if (!note?.text) return null;
  const g = geometry(note), svgText = noteSvg(note, g);
  const rel = `${DIR}/${hash(svgText)}.svg`;
  const state = files.get(rel);
  if (state !== "ready") {
    if (!state) {
      files.set(rel, "writing");
      fs.mkdir(`${appHome()}/${DIR}`, { recursive: true })
        .then(() => fs.writeFile(`${appHome()}/${rel}`, svgText))
        .then(() => { files.set(rel, "ready"); bump(); }, () => files.delete(rel));
    }
    return null;
  }
  const key = `${address}@${note.at}`;
  let up = false;
  if (!landed.has(key)) {
    if (Date.now() - (note.at ?? 0) < 5000) {
      up = true;
      if (!landing.has(key)) {
        landing.add(key);
        Promise.resolve().then(() => { landing.delete(key); landed.add(key); bump(); });
      }
    } else landed.add(key);
  }
  return div().id(`note-${address}`).absolute().left(Math.max(-6, 27 - g.W / 2)).bottom(15 - g.H / 2).w(g.W).h(g.H)
    .child(image(rel).absolute().left(0).top(up ? -14 : 0).w(g.W).h(g.H).opacity(up ? 0 : 1)
      .spring("top", { response: 420, damping: 0.42 }).transition("opacity", 140));
}
