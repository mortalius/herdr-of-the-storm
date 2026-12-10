// GitLab merge requests: finding their links in text and reading their state for a card. Pure functions, no Herdr
// calls, so `node test.mjs` checks them.

// `https://<host>[:port]/<group>/<…>/<project>/-/merge_requests/<iid>` (and the old form without `/-`).
// `/merge_requests/new?…` has no number and is no MR.
const LINK = /https?:\/\/([A-Za-z0-9.-]+(?::\d+)?)\/((?:[A-Za-z0-9._~%+-]+\/)*?[A-Za-z0-9._~%+-]+)\/(?:-\/)?merge_requests\/(\d+)/g;
// Documentation's placeholder hosts.
const PLACEHOLDER = /(^|\.)(example\.(com|org|net)|gitlab\.example|localhost)(:\d+)?$/i;

// The MRs a text names, first mention first, once each: [{url, host, project, iid}]. url is the canonical
// `https://<host>/<project>/-/merge_requests/<iid>`, whatever followed the number (`/diffs`, `#note_1`).
export function findMrs(text) {
  const out = [], seen = new Set();
  for (const m of String(text ?? "").matchAll(LINK)) {
    const [, host, project, iid] = m;
    if (PLACEHOLDER.test(host)) continue;
    const scheme = m[0].startsWith("https:") ? "https" : "http";
    const url = `${scheme}://${host}/${project}/-/merge_requests/${iid}`;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, host, project, iid: Number(iid), scheme });
  }
  return out;
}

// The text a person and Claude wrote in one transcript line: a person's prompt and Claude's text blocks.
// Tool calls and their results are left out: a tool listing fifty MRs would flood the panel, and Claude names
// the MR it made in its answer.
export function lineText(d) {
  if (!d || d.isSidechain || d.isMeta || d.isCompactSummary) return "";
  if (d.type !== "user" && d.type !== "assistant") return "";
  const c = d.message?.content;
  if (typeof c === "string") return d.type === "user" ? c : "";
  if (!Array.isArray(c)) return "";
  if (c.some((b) => b?.type === "tool_result")) return "";
  return c.filter((b) => b?.type === "text").map((b) => b.text ?? "").join("\n");
}

// The MRs in transcript lines (JSONL text); a line without "merge_requests" is not parsed.
export function mrsInLines(text) {
  const out = [], seen = new Set();
  for (const line of String(text ?? "").split("\n")) {
    if (!line.includes("merge_requests")) continue;
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    for (const mr of findMrs(lineText(d))) if (!seen.has(mr.url)) { seen.add(mr.url); out.push(mr); }
  }
  return out;
}

// What the card needs from GitLab's MR (GET /projects/:id/merge_requests/:iid) and its approvals
// (…/approvals; null when that call failed).
export function summarize(mr, approvals) {
  const by = (approvals?.approved_by ?? []).map((a) => a?.user?.name || a?.user?.username).filter(Boolean);
  return {
    title: mr.title ?? "",
    state: mr.state ?? "",
    draft: Boolean(mr.draft ?? mr.work_in_progress),
    merge: mr.detailed_merge_status ?? mr.merge_status ?? "",
    conflicts: Boolean(mr.has_conflicts),
    pipeline: mr.head_pipeline?.status ?? mr.pipeline?.status ?? null,
    author: mr.author?.name ?? "",
    source: mr.source_branch ?? "",
    target: mr.target_branch ?? "",
    approvals: approvals
      ? { by, required: Number(approvals.approvals_required) || 0, left: Number(approvals.approvals_left) || 0, approved: approvals.approved,
        // The token's owner: approved it already, may approve it (GitLab's answer for that user).
        mine: Boolean(approvals.user_has_approved), can: Boolean(approvals.user_can_approve) }
      : null,
    updated: mr.updated_at ?? "",
  };
}

// Tones: what a chip or the card's bar means. Colors are the view's business.
// ok: done or fine; bad: someone must act; wait: in progress; draft, merged, closed, dim: as named.
const PIPELINE = {
  success: ["passed", "ok"], failed: ["failed", "bad"], canceled: ["canceled", "dim"], skipped: ["skipped", "dim"],
  running: ["running", "wait"], pending: ["pending", "wait"], created: ["pending", "wait"], preparing: ["pending", "wait"],
  waiting_for_resource: ["pending", "wait"], scheduled: ["scheduled", "wait"], manual: ["manual", "wait"],
};
// detailed_merge_status (GitLab 15.6+); merge_status (older) gives can_be_merged / cannot_be_merged / unchecked.
const MERGE = {
  mergeable: ["ready", "ok"], can_be_merged: ["ready", "ok"],
  conflict: ["conflicts", "bad"], cannot_be_merged: ["conflicts", "bad"], need_rebase: ["rebase", "bad"],
  broken_status: ["broken", "bad"], blocked_status: ["blocked", "bad"], merge_request_blocked: ["blocked", "bad"],
  requested_changes: ["changes requested", "bad"], security_policy_violations: ["policy", "bad"],
  discussions_not_resolved: ["threads", "wait"], not_approved: ["needs approval", "wait"],
  ci_must_pass: ["pipeline", "wait"], ci_still_running: ["pipeline", "wait"], commits_status: ["commits", "wait"],
  external_status_checks: ["checks", "wait"], jira_association_missing: ["jira", "wait"], merge_time: ["merge time", "wait"],
  checking: ["checking", "dim"], unchecked: ["checking", "dim"], preparing: ["checking", "dim"], approvals_syncing: ["checking", "dim"],
};

// The card's chips, in order: state, approvals, pipeline, mergeability. [{key, text, tone, tip?}]
export function chips(info) {
  if (!info) return [];
  const out = [];
  const final = info.state === "merged" || info.state === "closed";
  if (info.state === "merged") out.push({ key: "state", text: "MERGED", tone: "merged" });
  else if (info.state === "closed") out.push({ key: "state", text: "CLOSED", tone: "closed" });
  else if (info.draft) out.push({ key: "state", text: "DRAFT", tone: "draft" });
  else out.push({ key: "state", text: "OPEN", tone: "ok" });
  const a = info.approvals;
  if (a && info.state !== "closed") {
    const given = a.by.length, tip = given ? `Approved by ${a.by.join(", ")}` : "No approvals yet";
    if (a.required > 0) {
      const done = a.left === 0;
      out.push({ key: "approvals", text: `${done ? "✓ " : ""}${given}/${a.required}`, tone: done ? "ok" : "wait", tip: `${tip}; ${a.required} required` });
    } else if (given) out.push({ key: "approvals", text: `✓ ${given}`, tone: "ok", tip });
    else if (!final) out.push({ key: "approvals", text: "0 approvals", tone: "dim", tip });
  }
  if (info.pipeline && !final) {
    const [text, tone] = PIPELINE[info.pipeline] ?? [info.pipeline.replace(/_/g, " "), "dim"];
    out.push({ key: "pipeline", text, tone, tip: `Pipeline: ${info.pipeline.replace(/_/g, " ")}` });
  }
  if (!final) {
    const status = info.conflicts ? "conflict" : info.merge;
    if (status && status !== "draft_status" && status !== "not_open") {
      const [text, tone] = MERGE[status] ?? [status.replace(/_/g, " "), "wait"];
      out.push({ key: "merge", text, tone, tip: `Merge: ${status.replace(/_/g, " ")}` });
    }
  }
  return out;
}

// The card's bar: merged, closed, draft, else the worst of its chips (bad over wait over ok); "dim" while unknown.
export function tone(info) {
  if (!info) return "dim";
  if (info.state === "merged") return "merged";
  if (info.state === "closed") return "closed";
  if (info.draft) return "draft";
  const tones = chips(info).slice(1).map((c) => c.tone);
  if (tones.includes("bad")) return "bad";
  if (tones.includes("wait")) return "wait";
  return "ok";
}

// Open MRs first (someone must act, then in progress, then ready, then drafts, then unknown), merged and
// closed at the bottom; newest first within each.
const RANK = { bad: 0, wait: 1, ok: 2, draft: 3, dim: 4, merged: 5, closed: 6 };
export function order(mrs) {
  return [...mrs].sort((a, b) => (RANK[tone(a.info)] - RANK[tone(b.info)]) || ((b.seen ?? 0) - (a.seen ?? 0)));
}

// What the token's owner can do about an MR's approval: "approve", "revoke" or null (unknown, settled, not allowed).
export function approval(info) {
  const a = info?.approvals;
  if (!a || settled(info)) return null;
  if (a.mine) return "revoke";
  return a.can ? "approve" : null;
}

// Merged and closed MRs no longer change: fetched once, they are not polled again.
export const settled = (info) => info?.state === "merged" || info?.state === "closed";

// GitLab's id for a project path: the path, URL-encoded.
export const apiBase = (mr) => `${mr.scheme ?? "https"}://${mr.host}/api/v4/projects/${encodeURIComponent(decodeURIComponent(mr.project))}/merge_requests/${mr.iid}`;
