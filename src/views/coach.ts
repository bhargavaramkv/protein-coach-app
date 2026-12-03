import { localDate, localTime, prettyDate } from "../dates";
import type { Issue } from "../github";
import { messageText, photoCount, stripSignature } from "../message";
import { loadIssues, store, sync } from "../store";
import { ago, banner, chip, skeleton } from "../ui/components";
import { composer } from "../ui/composer";
import { h } from "../ui/dom";
import { icon, mark } from "../ui/icons";

export const load = () => sync(loadIssues);

const thread = h("div", { class: "thread", role: "log", "aria-label": "Conversation with your coach", "aria-live": "polite" });
let lastSig: string | null = null; // what the thread last showed, to scroll only when something new arrives

export function view(): Node {
  lastSig = null;
  renderThread();
  return h("div", { class: "page coach" },
    h("header", { class: "page-head" },
      h("div", {}, h("p", { class: "eyebrow" }, "Your coach"), h("h1", {}, "Coach")),
      h("p", { class: "page-note" }, "Claude reads each message, logs it, and replies here, usually within a few minutes.")),
    h("div", { class: "coach-body" }, thread, h("div", { class: "dock" }, composer())));
}

/** Updates only the message list, so the composer keeps focus while replies arrive. */
export function renderThread() {
  const issues = store.issues;
  if (issues === undefined) { thread.replaceChildren(skeleton(["sk-bubble r", "sk-bubble", "sk-bubble r"])); return; }
  if (!issues.length) {
    thread.replaceChildren(h("div", { class: "coach-intro" },
      h("div", { class: "coach-avatar lg" }, mark(28)),
      h("h3", {}, "Tell me what you ate"),
      h("p", {}, "Plain words work: “2 roti, dal and a bowl of curd”. Add a photo of your plate or a nutrition label if you have one. I'll log it against your daily target and tell you what's left."),
      h("p", { class: "muted small" }, "You can also log a weight, fix a mistake, or ask for a week review.")));
    lastSig = "";
    return;
  }
  const items = [...issues].reverse();
  const nodes: Node[] = [];
  let lastDay = "";
  for (const i of items) {
    const d = localDate(new Date(i.created_at));
    if (d !== lastDay) { nodes.push(h("div", { class: "day-sep" }, h("span", {}, prettyDate(d)))); lastDay = d; }
    nodes.push(...messageNodes(i));
  }
  if (store.error && issues.length) nodes.push(banner("warn", store.error));
  const nearBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 120;
  thread.replaceChildren(...nodes);
  const sig = items.map((i) => `${i.number}:${i.comments}:${i.state}`).join(",");
  if (lastSig === null || (sig !== lastSig && nearBottom)) requestAnimationFrame(() => window.scrollTo({ top: document.body.scrollHeight }));
  lastSig = sig;
}

function messageNodes(i: Issue): Node[] {
  const created = new Date(i.created_at);
  const photos = photoCount(i.body);
  const kind = /\nkind: ask\n/.test(i.body ?? "") ? "ask" : "log";
  const forDate = (i.body ?? "").match(/\ndate: (\d{4}-\d{2}-\d{2})/)?.[1];
  const replies = store.comments.get(i.number) ?? [];
  const needsReply = i.labels.some((l) => l.name === "needs-reply");
  const out: Node[] = [h("div", { class: "msg me" },
    h("div", { class: "bubble" }, h("p", {}, messageText(i.body))),
    h("p", { class: "msg-meta" },
      kind === "ask" ? "Question · " : "",
      forDate && forDate !== localDate(created) ? `for ${prettyDate(forDate).toLowerCase()} · ` : "",
      photos ? h("span", { class: "meta-photo" }, icon("photo", 12), `${photos}`) : "",
      photos ? " · " : "",
      localTime(created)))];
  for (const c of replies) {
    out.push(h("div", { class: "msg coach-msg" },
      h("div", { class: "coach-avatar" }, mark(20)),
      h("div", {}, h("div", { class: "bubble" }, h("p", {}, stripSignature(c.body))), h("p", { class: "msg-meta" }, `Coach · ${localTime(new Date(c.created_at))}`))));
  }
  if (i.state === "open") {
    out.push(needsReply
      ? h("div", { class: "msg-status" }, chip("Your coach asked a question. Answer below.", "warn"))
      : h("div", { class: "msg-status" }, h("span", { class: "working" }, h("span", { class: "dots", "aria-hidden": "true" }, h("i"), h("i"), h("i")), `Claude is on it · sent ${ago(created.getTime())}`)));
  }
  return out;
}
