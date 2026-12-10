// Merge requests: the right sidebar's MRs tab (layout stack `right`, child `mrs`, beside `pins` and `notes`); the tab
// bar's MRs button is in hots-tabs. One list per space: the GitLab MR links that a person or Claude wrote in the
// Claude Code sessions of the shown space's terminals, each a card with its state, approvals, pipeline and
// mergeability. A click opens the MR in the browser; a right click offers Open, Copy link, Go to session, Refresh,
// Remove. An MR none of whose space's running Claude Code sessions names it (its terminal closed, Claude Code quit
// there, or another session started) goes down to "From closed sessions", which Clear all empties.
// Polled only while the tab is on screen: the transcripts every 15 s, the open MRs of running sessions every
// `mrs_refresh` seconds (a layout option); merged and closed ones, and those from closed sessions, when the tab
// comes on screen and on the header's refresh.
// Two roles by props().view: none, the panel; "menu", a card's right-click popup.
import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, run, openOverlay, closeOverlay, notify, theme, shared, setShared, spaces, panes, terminals, focused, layout, layoutOptions, window, settings, exec, checking } from "herdr";
import { chips, tone, order, settled, approval } from "./mr.js";
import { GitLab } from "./gitlab.js";
import { scanMachine } from "./scan.js";

const ICON = "mods/hots-mrs/merge.svg";
const chrome = (name) => `mods/workspace-chrome/${name}.svg`;
const icon = (path, size, color) => svg(path).size(size).flex_none().text_color(color);
const stop = (_e, cx) => cx.stop_propagation();

// The hero cards' gold (hots-sidebar's hero-card.js GOLD) for what is in progress; GitLab-like green, violet.
const GOLD = "#d4ad5c", GREEN = "#3fb950", VIOLET = "#a371f7";
// The Approve button: a filled yellow plate with dark text, the one thing on a card that acts on GitLab.
const YELLOW = "#f5c542", YELLOW_HOVER = "#ffd866", ON_YELLOW = "#1d1700";
const color = (tone, t) => ({ ok: GREEN, bad: t.blocked ?? "#f85149", wait: GOLD, merged: VIOLET, draft: t.muted, closed: t.dim, dim: t.dim })[tone] ?? t.dim;

// A card's right-click menu asks the panel (another copy, with its own localStorage) to refresh or remove an MR.
// #agent-guidance: always update in sync with AGENTS.md (the shared keys table)
const DO = "hots-mrs.do";
// {address: heroId} of the hero cards (hots-sidebar), for the portrait of the terminal an MR came from.
const HEROES = "hots-sidebar.heroes";

const SCAN_EVERY = 15000;
const TICK = 3000;
const PARALLEL = 4;
const refreshEvery = () => 1000 * (Number(layoutOptions()?.mrs_refresh) || 60);

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The space the window shows.
// #agent-guidance: always update in sync with mods/hots-notes/main.js (shownSpace)
function shownSpace() {
  const f = focused(), list = spaces();
  return list.find((s) => s.id === f?.space) ?? list.find((s) => s.active) ?? null;
}

// The MRs tab is on screen: the right sidebar shows, on this tab, in a visible window.
function onScreen() {
  const right = find(layout(), "right");
  return window()?.visible !== false && Boolean(right) && !right.hidden && right.active === "mrs";
}

// The default browser. From WSL, Windows' explorer.exe opens a URL in it (as hots-files' actions.js finds it).
function openUrl(url) {
  if (!/^https?:\/\/[^\s"']+$/.test(url)) return;
  const w = window(), say = (e) => notify({ title: "Could not open the MR", body: String(e), level: "error" });
  if (w?.platform === "windows" && settings()?.wsl) {
    exec("sh", ["-c", `x=$(command -v explorer.exe || echo "$(wslpath -u 'C:\\Windows')/explorer.exe") && "$x" "$1"`, "sh", url]).catch(say);
  } else if (w?.platform === "windows") exec("explorer.exe", [url]).catch(say);
  else exec(w?.platform === "macos" ? "open" : "xdg-open", [url]).catch(say);
}

const goTo = (address) => run("agent.focus", { terminal: address });
const liveTerminal = (address) => Boolean(address) && panes().some((p) => p.terminal === address);
const label = (m) => `${m.project.split("/").pop()}!${m.iid}`;

// The terminals of a space's tabs.
function spaceTerminals(space) {
  const tabs = new Set(space.tabs.map((t) => t.id));
  return [...new Set(panes().filter((p) => p.terminal && tabs.has(p.tab)).map((p) => p.terminal))];
}

export default class MergeRequests extends View {
  init(_props, cx) {
    this.view = props()?.view ?? "panel";
    if (checking()) return;
    if (this.view === "menu") return this.initMenu(cx);
    this.state = this.load();
    this.gitlab = new GitLab();
    this.hovered = null;
    this.scanning = false;
    this.fetching = new Set();
    // MRs being approved or revoked: their button shows a spinner.
    this.approving = new Set();
    this.lastScan = 0;
    this.space = null;
    this.shown = false;
    this.done = shared(DO)?.at ?? null;
    cx.timer.every(TICK, (cx) => this.tick(cx));
  }

  // ---- state: {spaces: {id: {mrs: {url: mr}, removed: {url: at}}}, scan: {address: {path, offset}}}
  // mr: {url, host, project, iid, scheme, from, seen, info?, error?, fetched?}

  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem("state") ?? "null"); } catch {}
    return { spaces: s?.spaces ?? {}, scan: s?.scan ?? {} };
  }

  save() {
    try { localStorage.setItem("state", JSON.stringify(this.state)); } catch {}
  }

  bucket(id) {
    return (this.state.spaces[id] ??= { mrs: {}, removed: {} });
  }

  // ---- work: only while the tab is on screen

  tick(cx) {
    if (!onScreen()) return;
    const space = shownSpace();
    if (!space) return;
    if (Date.now() - this.lastScan >= SCAN_EVERY) this.scan(space, cx);
    this.refresh(space.id, "due", cx);
  }

  // New links in the space's terminals' transcripts, one exec per machine.
  scan(space, cx) {
    if (this.scanning) return;
    this.scanning = true;
    this.lastScan = Date.now();
    const addresses = spaceTerminals(space);
    const machines = new Map();
    for (const address of addresses) {
      const machine = address.includes("/") ? address.split("/")[0] : null;
      if (!machines.has(machine)) machines.set(machine, []);
      machines.get(machine).push({ address, ...(this.state.scan[address] ?? {}) });
    }
    cx.spawn(async (cx) => {
      let found = 0;
      try {
        const bucket = this.bucket(space.id);
        for (const [machine, targets] of machines) {
          let result;
          try { result = await scanMachine(machine, targets); } catch (e) { this.scanError = String(e.message ?? e); continue; }
          this.scanError = null;
          for (const [address, r] of Object.entries(result)) {
            if (r.error) continue;
            this.state.scan[address] = { path: r.path, offset: r.offset };
            for (const mr of r.mrs) {
              if (bucket.removed[mr.url]) continue;
              const known = bucket.mrs[mr.url];
              // Named again in another session: it belongs to that one now (and comes back up if it was old).
              if (known) { if (known.path !== r.path) Object.assign(known, { path: r.path, from: address }); continue; }
              bucket.mrs[mr.url] = { ...mr, from: address, path: r.path, seen: Date.now() };
              found++;
            }
          }
        }
        this.save();
      } finally {
        this.scanning = false;
      }
      if (found) this.refresh(space.id, "due", cx);
      cx.notify();
    });
  }

  // Reads the MRs that are due: "due", never read or open and older than the refresh period; "open", never read
  // or open; "all", every one; a url, that one.
  // "due" leaves out the MRs of closed sessions once read.
  refresh(spaceId, which, cx) {
    const bucket = this.bucket(spaceId), period = refreshEvery(), now = Date.now();
    const space = spaces().find((s) => s.id === spaceId), current = space ? this.current(space) : () => false;
    const pick = {
      due: (m) => !m.fetched || (current(m) && !settled(m.info) && now - m.fetched >= period),
      open: (m) => !m.fetched || !settled(m.info),
      all: () => true,
    }[which] ?? ((m) => m.url === which);
    const due = Object.values(bucket.mrs).filter((m) => !this.fetching.has(m.url) && pick(m));
    if (!due.length) return;
    for (const m of due) this.fetching.add(m.url);
    cx.spawn(async (cx) => {
      const queue = [...due];
      const worker = async () => {
        for (let m; (m = queue.shift());) {
          let r;
          try { r = await this.gitlab.read(m); } catch (e) { r = { error: String(e) }; }
          const cur = this.bucket(spaceId).mrs[m.url];
          this.fetching.delete(m.url);
          if (!cur) continue;
          cur.fetched = Date.now();
          if (r.info) { cur.info = r.info; cur.error = null; cur.stale = false; }
          else { cur.error = r.error; cur.stale = Boolean(cur.info); cur.noToken = Boolean(r.noToken); }
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, due.length) }, worker));
      this.save();
      cx.notify();
    });
  }

  // Whether an MR is named by a Claude Code session running now in one of the space's terminals: the transcript it
  // was found in is one of theirs. An MR found before the transcript was recorded: its terminal runs Claude Code.
  current(space) {
    const claude = new Set(terminals().filter((x) => x.program?.key === "claude").map((x) => x.address));
    const live = spaceTerminals(space).filter((a) => claude.has(a));
    const paths = new Set(live.map((a) => this.state.scan[a]?.path).filter(Boolean));
    return (m) => (m.path ? paths.has(m.path) : live.includes(m.from));
  }

  // Clear all: every MR of a closed session goes, as × takes one (it does not come back).
  clearOld(space) {
    const bucket = this.bucket(space.id), current = this.current(space), now = Date.now();
    for (const m of Object.values(bucket.mrs)) {
      if (current(m)) continue;
      delete bucket.mrs[m.url];
      bucket.removed[m.url] = now;
    }
    this.save();
  }

  // Approve (op "approve") or take back ("unapprove") as the token's owner, then read the MR again.
  approve(spaceId, url, op, cx) {
    const m = this.state.spaces[spaceId]?.mrs[url];
    if (!m || this.approving.has(url)) return;
    this.approving.add(url);
    cx.spawn(async (cx) => {
      let r;
      try { r = await this.gitlab.approve(m, op); } catch (e) { r = { error: String(e) }; }
      this.approving.delete(url);
      const name = `${m.project.split("/").pop()}!${m.iid}`;
      if (r.ok) notify({ title: op === "unapprove" ? `Approval revoked: ${name}` : `Approved ${name}`, level: "success", timeout: 3000 });
      else notify({ title: op === "unapprove" ? `Could not revoke the approval of ${name}` : `Could not approve ${name}`, body: r.error, level: "error" });
      this.refresh(spaceId, url, cx);
      cx.notify();
    });
  }

  remove(spaceId, url) {
    const bucket = this.bucket(spaceId);
    delete bucket.mrs[url];
    bucket.removed[url] = Date.now();
    this.save();
  }

  // A request from a card's menu (DO), once each.
  handleRequest(cx) {
    const req = shared(DO);
    if (!req || req.at === this.done) return;
    this.done = req.at;
    if (!this.state.spaces[req.space]?.mrs[req.url]) return;
    // Called from render: the list drawn next already leaves a removed MR out.
    if (req.op === "remove") this.remove(req.space, req.url);
    else if (req.op === "refresh") this.refresh(req.space, req.url, cx);
    else if (req.op === "approve" || req.op === "unapprove") this.approve(req.space, req.url, req.op, cx);
  }

  render(cx) {
    if (this.view === "menu") return this.renderMenu();
    if (checking()) return div();
    this.handleRequest(cx);
    const space = shownSpace(), visible = onScreen();
    // Coming on screen, or another space shown: look at once rather than at the next tick.
    if (visible && (!this.shown || space?.id !== this.space)) {
      this.space = space?.id ?? null;
      this.lastScan = 0;
      if (space) { this.scan(space, cx); this.refresh(space.id, "open", cx); }
    }
    this.shown = visible;
    return this.renderPanel(space);
  }

  // ---- panel

  renderPanel(space) {
    const t = theme();
    const mrs = space ? order(Object.values(this.state.spaces[space.id]?.mrs ?? {})) : [];
    const current = space ? this.current(space) : () => true;
    const live = mrs.filter(current), old = mrs.filter((m) => !current(m));
    const noToken = [...new Set(mrs.filter((m) => m.noToken && !m.info).map((m) => m.host))];
    const busy = this.fetching.size > 0 || this.scanning;
    const head = h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(icon(ICON, 14, t.muted))
      .child(div().flex_none().text_color(t.foreground).child("MRs"))
      .child(div().flex_none().text_color(t.dim).child(mrs.length ? String(mrs.length) : ""))
      .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(space?.name ?? ""))
      .when(Boolean(space), (el) => el.child(div().id("refresh-all").size(24).flex_none().rounded(6).flex().items_center().justify_center()
        .hover((s) => s.bg(t.hover)).tooltip("Refresh").on_mouse_down("left", stop)
        .on_click((_e, cx) => { this.lastScan = 0; this.scan(space, cx); this.refresh(space.id, "all", cx); cx.notify(); })
        .child(busy ? icon(chrome("spinner"), 13, t.muted).spin(900) : icon("mods/hots-mrs/refresh.svg", 13, t.muted))));
    const root = v_flex().size_full().min_h(0).bg(t.chrome).border_l(1).border_color(t.border).text_size(13).child(head);
    if (!space) return root.child(div().p(16).text_color(t.dim).child("No space is shown."));
    const notes = [
      ...noToken.map((host) => `No GitLab token for ${host}. Store one for git (git credential, e.g. ~/.git-credentials), or set GITLAB_HOST=${host} and GITLAB_TOKEN.`),
      ...(this.scanError ? [`Could not read the sessions: ${this.scanError}`] : []),
    ];
    const notice = (text, i) => div().mx(8).px(10).py(6).rounded(6).text_size(12).text_color(t.muted).bg(t.raised).border_1().border_color(t.border).child(text);
    if (!mrs.length) {
      return root.child(v_flex().p(16).gap(6).text_color(t.dim)
        .child(div().text_color(t.muted).child("No merge requests yet"))
        .child(div().text_size(12.5).child("GitLab MR links that you or Claude write in this space's Claude Code sessions show up here, with their state, approvals and pipeline.")))
        .children(notes.map(notice));
    }
    // From closed sessions: below the live ones, under a line with its count and Clear all; only when there are some.
    const oldHead = h_flex().flex_none().mx(8).mt(live.length ? 8 : 0).pt(8).gap(8).items_center()
      .when(live.length > 0, (el) => el.border_t(1).border_color(t.border))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(`From closed sessions · ${old.length}`))
      .child(div().id("clear-old").h(23).px(7).flex_none().flex().items_center().rounded(5).text_size(12).text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Remove every MR from closed sessions")
        .on_mouse_down("left", stop).on_click((_e, cx) => { this.clearOld(space); this.hovered = null; cx.notify(); })
        .child("Clear all"));
    return root.child(v_flex().id("mrs-list").flex_1().min_h(0).py(8).gap(6).overflow_y_scroll()
      .children(notes.map(notice))
      .when(!live.length, (el) => el.child(div().px(16).text_size(12.5).text_color(t.dim).child("No merge requests in the running sessions.")))
      .children(live.map((m) => this.card(m, space.id, t, false)))
      .when(old.length > 0, (el) => el.child(oldHead).children(old.map((m) => this.card(m, space.id, t, true)))));
  }

  card(m, spaceId, t, old) {
    const hovered = this.hovered === m.url, info = m.info, bar = color(tone(info), t);
    const final = settled(info), hero = shared(HEROES)?.[m.from];
    const title = info?.title || label(m);
    const tip = [info?.title, info && `${info.source} → ${info.target}`, info?.author && `by ${info.author}`, m.url].filter(Boolean).join("\n");
    const chip = (c) => {
      const col = color(c.tone, t);
      const el = div().id(`chip-${m.url}-${c.key}`).h(19).px(6).flex_none().flex().items_center().rounded(4)
        .text_size(10.8).font_bold().text_color(col).bg(col + "22").border_1().border_color(col + "55")
        .child(c.text);
      return c.tip ? el.tooltip(c.tip) : el;
    };
    const list = chips(info);
    if (!info && m.error) list.push({ key: "error", text: "unknown", tone: "dim", tip: m.error });
    else if (!info) list.push({ key: "loading", text: "loading…", tone: "dim" });
    if (m.stale) list.push({ key: "stale", text: "stale", tone: "dim", tip: m.error ?? "" });
    const menu = (_e, cx) => {
      cx.stop_propagation();
      const can = approval(info);
      openOverlay({ mod: "hots-mrs", kind: "popup", width: 200, height: 2 * 5 + (can ? 6 : 5) * 31,
        props: { view: "menu", url: m.url, space: spaceId, from: m.from ?? null, approval: can } });
    };
    // A card as hots-pins draws its pins: raised and framed, a bar on its left in the MR's overall color.
    return h_flex().id(`mr-${m.url}`).relative().flex_none().mx(8).pl(15).pr(9).py(9).gap(9).rounded(8)
      .items_start().cursor_pointer().bg(t.raised).border_1().border_color(t.border)
      .when(final || old, (el) => el.opacity(final ? 0.62 : 0.8))
      .hover((s) => s.bg(t.hover).border_color(bar + "80"))
      .child(div().absolute().left(5).top(8).bottom(8).w(3).rounded(2).bg(hovered ? bar : bar + "aa"))
      .on_hover((on, cx) => { if (on) this.hovered = m.url; else if (hovered) this.hovered = null; cx.notify(); })
      .on_click(() => openUrl(m.url))
      .on_mouse_down("right", menu)
      .tooltip(tip)
      .child(v_flex().flex_1().min_w(0).gap(5)
        .child(div().truncate().text_size(13.6).text_color(t.foreground).child(title))
        .child(h_flex().gap(6).items_center().min_w(0)
          .when(typeof hero === "string" && !hero.startsWith("-"), (el) => el.child(image(`mods/hots-sidebar/heroes/${hero}.png`).size(19).flex_none().rounded(4)))
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.dim).child(`${m.project}!${m.iid}`)))
        .child(h_flex().gap(5).flex_wrap().items_center().children(list.map(chip)))
        // Approve right on the card, on a row of its own, when the token's owner may and has not; taking it back is in the menu.
        .when(approval(info) === "approve", (el) => el.child(h_flex().pt(2).child(this.approveButton(m, spaceId, t)))))
      .when(hovered, (el) => el.child(div().id(`rm-${m.url}`).size(22).flex_none().rounded(5).flex().items_center().justify_center()
        .hover((s) => s.bg(t.selected)).tooltip("Remove").on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.remove(spaceId, m.url); this.hovered = null; cx.notify(); })
        .child(icon(chrome("x"), 13, t.muted))));
  }

  approveButton(m, spaceId, t) {
    const busy = this.approving.has(m.url);
    return h_flex().id(`approve-${m.url}`).h(24).px(10).gap(5).flex_none().items_center().rounded(5).cursor_pointer()
      .text_size(12).font_bold().text_color(ON_YELLOW).bg(busy ? YELLOW + "aa" : YELLOW).border_1().border_color(YELLOW_HOVER)
      .hover((s) => s.bg(YELLOW_HOVER)).tooltip("Approve as you (your GitLab token)")
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.approve(spaceId, m.url, "approve", cx); cx.notify(); })
      .child(busy ? icon(chrome("spinner"), 12, ON_YELLOW).spin(900) : icon(chrome("check"), 12, ON_YELLOW))
      .child(busy ? "Approving…" : "Approve");
  }

  // ---- a card's right-click menu, drawn as hots-pane's menu.js draws its menus (PAD 5, ROW 31)
  // #agent-guidance: always update in sync with mods/hots-pins/main.js (renderCardMenu: the look)

  initMenu(cx) {
    this.at = 0;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  renderMenu() {
    const t = theme(), { url, space, from, overlay } = props();
    const ask = (op) => setShared(DO, { op, url, space, at: Date.now() });
    const rows = [
      { label: "Open in browser", icon: "mods/hots-mrs/external.svg", act: () => openUrl(url) },
      { label: "Copy link", icon: "mods/hots-mrs/copy.svg", act: (cx) => { cx.write_to_clipboard(url); notify({ title: "Copied the MR link", level: "success", timeout: 2000 }); } },
      { label: "Go to session", icon: chrome("terminal"), off: !liveTerminal(from), act: () => goTo(from) },
      ...(props().approval === "approve" ? [{ label: "Approve", icon: chrome("check"), act: () => ask("approve") }] : []),
      ...(props().approval === "revoke" ? [{ label: "Revoke approval", icon: chrome("x"), act: () => ask("unapprove") }] : []),
      { label: "Refresh", icon: "mods/hots-mrs/refresh.svg", act: () => ask("refresh") },
      { label: "Remove", icon: chrome("x"), act: () => ask("remove") },
    ];
    const choose = (i, cx) => { if (rows[i]?.off) return; rows[i]?.act(cx); closeOverlay(overlay); };
    return v_flex().id("mr-menu").track_focus(this.handle).w_full().min_h(0).p(5).bg(t.popover).text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "escape") return closeOverlay(overlay);
        if (e.key === "down") this.at = (this.at + 1) % rows.length;
        else if (e.key === "up") this.at = (this.at + rows.length - 1) % rows.length;
        else if (e.key === "enter") return choose(this.at, cx);
        else return;
        cx.notify();
      })
      .children(rows.map((it, i) => h_flex().id(`mm-${i}`).h(31).px(8).gap(9).rounded(7).items_center().text_color(it.off ? t.dim : t.foreground)
        .when(i === this.at && !it.off, (el) => el.bg(t.selected)).when(!it.off, (el) => el.hover((s) => s.bg(t.hover)))
        .on_click((_e, cx) => choose(i, cx))
        .child(icon(it.icon, 14, t.muted))
        .child(div().flex_1().child(it.label))));
  }
}
