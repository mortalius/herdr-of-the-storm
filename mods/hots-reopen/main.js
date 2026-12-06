// Herdr of the Storm: a clone of Herdr's reopen-tab (0.1.20), bound to ctrl-shift-t in the layout's keys.
// On top of it: Claude Code comes back in its own conversation (plan.js claudeRun), the card keeps its hero,
// MVP and sticky note, a closed pin tab comes back too, and `props.view: "menu"` is the sidebar's
// right-click list of recent closes. The agent adapter (MCP, CLI) stayed with reopen-tab.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hc, exec, spaces, panes, terminals, theme, props, run, closeOverlay, notify, appHome, readTextFile, shared, setShared, keys, window, settings } from "herdr";
import * as fs from "fs/promises";
import { closedTabs, nextClose, position, splitArgv, tabArgv, start, names, tabName, base, readLedger, addToLedger, describe, machineOf, claudeRun, RESUME } from "./plan.js";

// This mod's own folder under the app home: the ledger of reopened tabs, and the request/result pair
// its menu (and reopen-tab's agent adapter, for that mod) uses to pick one close.
const DATA = () => `${appHome()}/data/hots-reopen`;

// A card's looks, kept by terminal address; a reopened terminal has a new one.
// #agent-guidance: always update in sync with mods/hots-sidebar/views/hero-card.js (HEROES_KEY, MVP) and views/sticky.js (NOTES)
const LOOKS = ["hots-sidebar.heroes", "hots-sidebar.spotlight", "hots-sidebar.notes"];
// Pin tabs closed, newest last ({pin, name, space, closed}): written by hots-sidebar, which sees panes go.
// #agent-guidance: always update in sync with mods/hots-sidebar/views/closed-pins.js (CLOSED_PINS) and mods/hots-pins/main.js (TABS, toTab)
const CLOSED_PINS = "hots-reopen.pins";
const PIN_TABS = "hots-pins.tabs";

// The status line snapshot of a terminal (its local id in $1) on its machine: `at, session, folder`, the
// last shell prompt's time, and 1 if the transcript is there. See plan.js claudeRun.
// #agent-guidance: always update in sync with the status line wrapper and resume hook (~/.claude/statusline-herdr.sh, ~/.claude/herdr-resume.sh: snapshot and stamp paths, fields)
const SNAPSHOT = `c="\${XDG_CACHE_HOME:-$HOME/.cache}"; s="$c/herdr-statusline/$1"
[ -f "$s" ] && command -v jq >/dev/null || exit 0
jq -r '[.at, (.input.session_id // ""), (.input.workspace.project_dir // .input.cwd // "")] | @tsv' "$s"
cat "$c/herdr-resume/$1" 2>/dev/null || echo 0
t=$(jq -r '.input.transcript_path // ""' "$s"); [ -n "$t" ] && [ -f "$t" ] && echo 1 || echo 0`;

/** Puts Claude Code back over a closed terminal's record when it was running there (else leaves it). */
async function claudeBack(record) {
  const machine = machineOf(record.address);
  if (!machine) return; // This computer's core has no status line wrapper.
  try {
    const r = await exec("sh", ["-c", SNAPSHOT, "sh", record.address.slice(machine.length + 1)], { on: machine });
    const back = r.code === 0 && claudeRun(r.stdout, record);
    if (back) Object.assign(record, back, { claude: true });
  } catch (_) {}
}

/** The old terminal's hero, MVP and note go to the new one. */
function carry(from, to) {
  if (!from || !to || from === to) return;
  for (const key of LOOKS) {
    const all = shared(key);
    if (!all || !(from in all)) continue;
    const next = { ...all, [to]: all[from] };
    delete next[from];
    setShared(key, next);
  }
}

/** Closed pin tabs that are still closed, newest first. */
function closedPins() {
  const open = shared(PIN_TABS) ?? {};
  const live = new Set(panes().map((p) => p.pane));
  return (shared(CLOSED_PINS) ?? []).filter((c) => !live.has(open[c.pin])).sort((a, b) => b.closed - a.closed);
}

async function reopenPin(cx, closed) {
  const space = spaces().some((s) => s.id === closed.space) ? closed.space : null;
  const before = new Set(panes().map((p) => p.pane));
  run("tab.new", { name: closed.name, mod: "hots-pins", props: { view: "view", id: closed.pin, tab: true }, ...(space ? { space } : {}) });
  const made = await until(cx, () => panes().find((p) => p.mod === "hots-pins" && !before.has(p.pane)), "pin's tab");
  run("pane.rename", { pane: made.pane, name: closed.name });
  setShared(PIN_TABS, { ...(shared(PIN_TABS) ?? {}), [closed.pin]: made.pane });
  setShared(CLOSED_PINS, (shared(CLOSED_PINS) ?? []).filter((c) => c !== closed && !(c.pin === closed.pin && c.closed === closed.closed)));
  run("pane.focus", { pane: made.pane });
  return { reopened: [{ pin: closed.pin, name: closed.name }] };
}

/** Everything that can come back, newest first: closed tabs (each `{tab}`) and pin tabs (`{pin}`). */
async function closes() {
  const records = await closedRecords();
  const open = new Set(spaces().flatMap((s) => s.tabs.map((t) => t.id)));
  const ledger = readLedger(await read("ledger.json"));
  const tabs = closedTabs(records, open, new Set(ledger.tabs), ledger.born);
  return { ledger, tabs, all: [...tabs, ...closedPins()].sort((a, b) => b.closed - a.closed) };
}
const REQUEST_MS = 15000;
// #agent-guidance: always update in sync with mods/hots-sidebar/views/lists.js (closedMenu: the popup's height)
export const MENU_ROWS = 6;
const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

const wait = (cx, ms) => new Promise((resolve) => cx.timer.after(ms, () => resolve()));

/** Commands apply after this script yields: poll until `found()` sees the result. */
async function until(cx, found, what) {
  for (let i = 0; i < 320; i++) {
    const v = found();
    if (v) return v;
    await wait(cx, 25);
  }
  throw new Error(`Herdr did not make the ${what}`);
}

async function read(name) {
  try {
    return await readTextFile(`${DATA()}/${name}`);
  } catch (_) {
    return "";
  }
}

// The folder is made on first use: reopen-tab's installer made its own, a clone has none.
const write = (name, value) => fs.mkdir(DATA(), { recursive: true })
  .then(() => fs.writeFile(`${DATA()}/${name}`, JSON.stringify(value, null, 2) + "\n"));

async function remember(change) {
  await write("ledger.json", addToLedger(readLedger(await read("ledger.json")), change));
}

/** An agent's fresh request for one closed tab (else the newest close). */
async function request() {
  try {
    const r = JSON.parse(await read("request.json"));
    const done = JSON.parse((await read("result.json")) || "{}");
    return r?.id && Date.now() - r.at < REQUEST_MS && done.id !== r.id ? r : null;
  } catch (_) {
    return null;
  }
}

/** Finished terminals that were killed while in a Herdr tab, with their full records. */
async function closedRecords() {
  const ls = await hc(["ls", "--all", "--json"]);
  if (ls.code !== 0) throw new Error(ls.stderr.trim() || "hc ls failed");
  const listed = (JSON.parse(ls.stdout).terminals || []).filter((t) => t.state === "finished" && t.reason === "killed" && t.where);
  const records = [];
  for (let i = 0; i < listed.length; i += 16) {
    const batch = await Promise.all(listed.slice(i, i + 16).map(async (t) => {
      try {
        const r = await hc(["get", t.address, "--json"]);
        // Keep the machine-qualified address `ls` gave.
        return r.code === 0 ? { ...JSON.parse(r.stdout), address: t.address } : null;
      } catch (_) {
        return null;
      }
    }));
    records.push(...batch.filter(Boolean));
  }
  return records;
}

/** The folder still exists there (else the tab starts in its space's folder). */
async function exists(folder, machine) {
  if (!folder) return false;
  try {
    const r = await exec("sh", ["-c", 'test -d "$1"', "sh", folder], machine ? { on: machine } : {});
    return r.code === 0;
  } catch (_) {
    return true; // No sh there (Windows): let Herdr try.
  }
}

/** A space nobody named is called after its repo or folder: reopen it unnamed too. */
async function spaceName(name, folder, machine) {
  if (!name || name === "~" || name === base(folder)) return "";
  try {
    const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, ...(machine ? { on: machine } : {}) });
    if (r.code === 0 && base(r.stdout.trim()) === name) return "";
  } catch (_) {}
  return name;
}

const tabsOf = (space) => spaces().find((s) => s.id === space)?.tabs || [];
const panesIn = (tab) => panes().filter((p) => p.tab === tab).map((p) => p.pane);

/** When each open tab in a space was made: first made, for one reopened before; else its oldest
 *  terminal (null for a tab of mods only). */
function tabAges(space, firstMade) {
  const born = new Map(terminals().map((t) => [t.address, t.created_ms]));
  return tabsOf(space).map((tab) => {
    const times = panes().filter((p) => p.tab === tab.id && p.terminal).map((p) => born.get(p.terminal)).filter((v) => v != null);
    return { created: firstMade[tab.id] ?? (times.length ? Math.min(...times) : null) };
  });
}

/** The rest of a closed tab's panes, side by side after its first, sharing the width evenly. */
async function splitRest(cx, tab, first, rest) {
  let last = first;
  for (const t of rest) {
    const before = new Set(panesIn(tab));
    const argv = splitArgv(t, RESUME, !machineOf(t.address) && window()?.platform === "windows" && !settings()?.wsl);
    run("pane.split", { pane: last, direction: "right", ...(argv ? { argv } : {}) });
    last = await until(cx, () => panesIn(tab).find((p) => !before.has(p)), "split");
  }
  if (rest.length) for (const p of panesIn(tab)) run("layout.resize", { id: p, weight: 1 });
}

/** Opens a new tab in `space` like the closed one; returns its ids. */
async function reopenTab(cx, space, closed, fallbackFolder, firstMade) {
  const [first, ...rest] = closed.terminals;
  const name = tabName(names(closed.where, spaces().find((s) => s.id === space)?.name).tab);
  const index = position(tabAges(space, firstMade), closed.created);
  const folder = (await exists(start(first).folder, closed.machine)) ? start(first).folder : fallbackFolder;
  const argv = tabArgv(first, RESUME);
  const before = new Set(tabsOf(space).map((t) => t.id));
  run("tab.new", { space, ...(name ? { name } : {}), ...(folder ? { folder } : {}), ...(argv ? { argv } : {}) });
  const tab = (await until(cx, () => tabsOf(space).find((t) => !before.has(t.id)), "tab")).id;
  const pane = await until(cx, () => panesIn(tab)[0], "tab's pane");
  await splitRest(cx, tab, pane, rest);
  if (index) run("tab.move", { id: tab, index });
  return { tab, pane };
}

/** Opens a new space like the closed one, with its first tab; returns its ids. */
async function reopenSpace(cx, plan) {
  const closed = plan.tabs[0];
  const [first, ...rest] = closed.terminals;
  const folder = (await exists(start(first).folder, plan.machine)) ? start(first).folder : "";
  const name = await spaceName(names(plan.where).space, folder, plan.machine);
  const tab = tabName(names(closed.where).tab);
  const argv = tabArgv(first, RESUME);
  const before = new Set(spaces().map((s) => s.id));
  run("space.new", { ...(name ? { name } : {}), ...(folder ? { folder } : {}), ...(tab ? { tab } : {}), ...(argv ? { argv } : {}), ...(plan.machine ? { machine: plan.machine } : {}) });
  const space = (await until(cx, () => spaces().find((s) => !before.has(s.id)), "space")).id;
  const firstTab = (await until(cx, () => tabsOf(space)[0], "space's tab")).id;
  const pane = await until(cx, () => panesIn(firstTab)[0], "tab's pane");
  await remember({ spaces: { [plan.oldSpace]: space } });
  await splitRest(cx, firstTab, pane, rest);
  return { space, tab: firstTab, pane };
}

export default class ReopenTab extends View {
  init(_props, cx) {
    if (props()?.view === "menu") return this.initMenu(cx);
    this.text = "Looking for a closed tab…";
    cx.spawn(async (cx) => {
      const asked = await request();
      let result;
      try {
        result = { ok: true, ...(await this.reopen(cx, asked?.tab || null)) };
      } catch (e) {
        result = { ok: false, error: String(e?.message || e) };
        notify({ title: "Couldn't reopen the tab", body: result.error, level: "error" });
      }
      try {
        await write("result.json", { id: asked?.id || null, at: Date.now(), ...result });
      } finally {
        closeOverlay(props().overlay);
      }
    });
  }

  /** Reopens `wanted` (a closed tab's id), or the newest close. Returns what came back. */
  async reopen(cx, wanted) {
    const { ledger, tabs, all } = await closes();
    const pin = wanted?.startsWith("pin:") ? all.find((c) => c.pin && `pin:${c.pin}:${c.closed}` === wanted) : !wanted && all[0]?.pin ? all[0] : null;
    if (pin) {
      this.text = `Reopening ${pin.name}…`;
      cx.notify();
      return reopenPin(cx, pin);
    }
    const plan = nextClose(tabs, new Set(spaces().map((s) => s.id)), ledger.spaces, wanted);
    if (!plan) {
      if (wanted) throw new Error(`No closed tab ${wanted} to reopen`);
      notify({ title: "No closed tab to reopen", level: "info", timeout: 2500 });
      return { reopened: [] };
    }
    // Claimed first, so a second press while this one works takes the next close.
    await remember({ tabs: plan.tabs.map((t) => t.tab) });
    const tab = tabName(names(plan.tabs[0].where).tab);
    this.text = plan.newSpace && plan.tabs.length > 1 ? `Reopening ${plan.tabs.length} tabs of ${names(plan.where).space}…` : `Reopening ${tab || "tab"}…`;
    cx.notify();
    await Promise.all(plan.tabs.flatMap((t) => t.terminals).map(claudeBack));

    let shown;
    const made = [];
    if (plan.newSpace) {
      shown = await reopenSpace(cx, plan);
      made.push(shown.tab);
      const folder = spaces().find((s) => s.id === shown.space)?.folder || "";
      for (const closed of plan.tabs.slice(1)) made.push((await reopenTab(cx, shown.space, closed, folder, ledger.born)).tab);
    } else {
      const folder = spaces().find((s) => s.id === plan.space)?.folder || "";
      shown = { space: plan.space, ...(await reopenTab(cx, plan.space, plan.tabs[0], folder, ledger.born)) };
      made.push(shown.tab);
    }
    // Each pane's terminal is its closed one's successor: the card keeps its looks.
    plan.tabs.forEach((closed, i) => {
      const now = panes().filter((p) => p.tab === made[i]);
      closed.terminals.forEach((t, j) => carry(t.address, now[j]?.terminal));
    });
    // A reopened tab keeps its first-made time, so its place survives another close.
    await remember({ born: Object.fromEntries(plan.tabs.map((closed, i) => [made[i], closed.created])) });
    run("space.select", { id: shown.space });
    run("tab.select", { id: shown.tab });
    run("pane.focus", { pane: shown.pane });
    return {
      reopened: plan.tabs.map((closed, i) => ({ ...describe(closed, RESUME), now: { space: shown.space, tab: made[i] } })),
      new_space: plan.newSpace,
    };
  }

  // The sidebar's right-click menu: the recent closes, the first one what ctrl-shift-t brings back.
  initMenu(cx) {
    this.menu = null;
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async (cx) => {
      try {
        const { all } = await closes();
        const list = all.slice(0, MENU_ROWS);
        await Promise.all(list.filter((c) => c.terminals).map((c) => claudeBack(c.terminals[0])));
        this.menu = list;
      } catch (e) {
        this.menu = [];
        this.error = String(e?.message || e);
      }
      cx.notify();
    });
  }

  // The reopen runs where the key's does (mod.open: the popup at the top), told which close by request.json.
  // Closing this popup ends its pending tasks, so it closes only once the request is written.
  async choose(i) {
    const c = this.menu?.[i];
    if (!c || this.choosing) return;
    this.choosing = true;
    const tab = c.pin ? `pin:${c.pin}:${c.closed}` : c.tab;
    try {
      await write("request.json", { id: `menu-${Date.now()}`, tab, at: Date.now() });
    } catch (e) {
      notify({ title: "Couldn't reopen the tab", body: String(e?.message || e), level: "error" });
    }
    closeOverlay(props().overlay);
    run("mod.open", { name: "hots-reopen" });
  }

  renderMenu() {
    const t = theme(), list = this.menu;
    const ago = (ms) => {
      const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
      return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
    };
    const key = keys().find((k) => k.action === "mod.open:hots-reopen")?.keys ?? "";
    const row = (c, i) => {
      const where = c.pin ? null : names(c.where, spaces().find((s) => s.id === c.space)?.name);
      const claude = !c.pin && c.terminals[0]?.claude;
      const name = c.pin ? c.name : tabName(where.tab) || (claude ? "Claude Code" : "Terminal");
      const space = c.pin ? spaces().find((s) => s.id === c.space)?.name : where.space;
      const icon = c.pin ? svg("mods/workspace-chrome/pin.svg").size(14).text_color("#d4ad5c")
        : claude ? image("icons/claude.svg").size(14) : svg("mods/workspace-chrome/terminal.svg").size(14).text_color(t.muted);
      return h_flex().id(`closed-${i}`).h(36).px(8).gap(9).rounded(7).items_center().cursor_pointer()
        .when(i === this.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
        .on_click(() => this.choose(i))
        .child(div().flex_none().child(icon))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_color(t.foreground).child(name))
          .child(div().truncate().text_size(11).text_color(t.dim).child([space, ago(c.closed)].filter(Boolean).join(" · "))))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(i === 0 ? key : ""));
    };
    return v_flex().id("hots-reopen-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        const n = list?.length ?? 0;
        if (e.key === "escape") return closeOverlay(props().overlay);
        if (!n) return;
        if (e.key === "down") this.at = (this.at + 1) % n;
        else if (e.key === "up") this.at = (this.at + n - 1) % n;
        else if (e.key === "enter") return this.choose(this.at);
        else return;
        cx.notify();
      })
      .child(h_flex().h(26).px(8).items_center().text_size(11).font_medium().text_color(t.dim).child("Reopen closed tab"))
      .when(!list, (el) => el.child(div().h(36).px(8).flex().items_center().text_color(t.dim).child("Looking…")))
      .when(Boolean(list) && !list.length, (el) => el.child(div().h(36).px(8).flex().items_center().text_color(t.dim)
        .child(this.error ? `Couldn't list closed tabs: ${this.error}` : "Nothing closed to reopen")))
      .when(Boolean(list?.length), (el) => el.children(list.map(row)));
  }

  render() {
    if (props()?.view === "menu") return this.renderMenu();
    const t = theme();
    return h_flex().id("hots-reopen").w_full().h(40).px(14).gap(10).items_center()
      .rounded(10).bg(t.popover).border(1).border_color(t.border)
      .text_size(13).text_color(t.foreground)
      .children([
        div().w(12).text_color(t.accent).frames(SPIN, 80),
        div().flex_1().min_w(0).truncate().child(this.text),
      ]);
  }
}
