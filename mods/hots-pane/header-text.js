// What the pane's header writes: its folder and its id chip, and where the layout puts it. Pure: `home`
// comes in as a parameter.

// A folder under home as ~/…; null as "".
export function folder(cwd, home) {
  if (!cwd) return "";
  const h = home;
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

// What the id chip shows and what a double-click copies.
export function paneId(p) {
  if (p.terminal) return { shown: p.terminal, copied: p.terminal };
  const short = p.pane.replace(/^((?:[^/]+\/)?p[0-9a-f]{6})[0-9a-f]+$/, "$1…");
  return { shown: short, copied: p.pane };
}

// The layout's first visible tab frame (`content.tab` with its `pane`), the active child of a
// stack included (Herdr's pane 0.1.15): its `header.position` says where this header sits.
export function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter((child) => !child.hidden);
    children = [visible.find((child) => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) {
    const frame = paneFrame(child);
    if (frame) return frame;
  }
  return null;
}
