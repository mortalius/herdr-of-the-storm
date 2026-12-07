// Herdr of the Storm: pin tabs closed, for hots-reopen (ctrl-shift-t, the sidebar's right-click menu). Core keeps
// finished terminals, so hots-reopen finds closed terminal tabs there; a pin tab is a mod pane, which leaves no
// record. The sidebar sees every pane change, so it notes each pin tab it saw open that is gone.
// #agent-guidance: always update in sync with mods/hots-reopen/main.js (CLOSED_PINS, closedPins, reopenPin) and mods/hots-pins/main.js (TABS)
import { shared, setShared, panes, spaces } from "herdr";

export const CLOSED_PINS = "hots-reopen.pins"; // [{pin, name, space, closed}], newest last
const PIN_TABS = "hots-pins.tabs"; // {pinId: pane}
const KEEP = 10;

const seen = new Map(); // pane -> {pin, name, space}, for pin tabs seen open since this mod started

export function watchPins() {
  const ps = panes(), sp = spaces();
  const byPane = new Map(ps.map((p) => [p.pane, p]));
  for (const [pin, pane] of Object.entries(shared(PIN_TABS) ?? {})) {
    const p = byPane.get(pane);
    const space = p && sp.find((s) => s.tabs.some((c) => c.id === p.tab))?.id;
    if (p) seen.set(pane, { pin, name: p.name ?? p.title, space });
  }
  const gone = [], tabs = shared(PIN_TABS) ?? {};
  for (const [pane, info] of seen) {
    if (byPane.has(pane)) continue;
    seen.delete(pane);
    // A machine that goes away takes its spaces along: only a pane whose space is still there was closed.
    // A removed pin's tab is dropped from PIN_TABS before it closes (hots-pins' unpin): nothing to reopen.
    if (tabs[info.pin] === pane && info.space && sp.some((s) => s.id === info.space)) gone.push({ ...info, closed: Date.now() });
  }
  // Setting shared re-renders every mod: not from inside a render.
  if (gone.length) Promise.resolve().then(() => setShared(CLOSED_PINS, [...(shared(CLOSED_PINS) ?? []), ...gone].slice(-KEEP)));
}
