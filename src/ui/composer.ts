/**
 * The message composer. One instance for the whole app: it lives in the Coach dock or in the
 * quick-log sheet, so a half-written message and attached photos survive moving between screens.
 */
import { addDays, localDate, localTime, prettyDate } from "../dates";
import type { Issue } from "../github";
import { toJpegBase64 } from "../image";
import { issueBody, issueTitle, type Kind } from "../message";
import { emit, store } from "../store";
import { button, segmented } from "./components";
import { h } from "./dom";
import { icon } from "./icons";

const SUGGEST: Record<Kind, string[]> = {
  log: ["3 egg omelette, 2 brown bread, chai", "Lunch: 3 roti, dal, chicken curry", "1 scoop whey in milk", "Weight 61.4"],
  ask: ["How am I doing today?", "Week review", "What should I eat tonight to hit protein?"],
};

const st = { kind: "log" as Kind, date: localDate(), photos: [] as { file: File; url: string }[], sending: "", error: "" };
let onSent: (i: Issue) => void = () => {};
export const setOnSent = (fn: (i: Issue) => void) => { onSent = fn; };

const textarea = h("textarea", { id: "composer-text", rows: "2", "aria-label": "Message to your coach", enterkeyhint: "send" }) as HTMLTextAreaElement;
const fileInput = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, "aria-hidden": "true", tabindex: "-1" }) as HTMLInputElement;
const root = h("form", { class: "composer", "aria-label": "Message your coach" });

function autosize() {
  textarea.style.setProperty("height", "auto");
  textarea.style.setProperty("height", `${Math.min(textarea.scrollHeight, 220)}px`);
}

function dateSelect() {
  const sel = h("select", { class: "select", "aria-label": "Which day this is for" }) as HTMLSelectElement;
  const today = localDate();
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, -i);
    sel.append(h("option", { value: d, selected: d === st.date }, prettyDate(d)));
  }
  if (st.date < addDays(today, -6)) sel.append(h("option", { value: st.date, selected: true }, prettyDate(st.date)));
  sel.addEventListener("change", () => { st.date = sel.value; });
  return h("label", { class: "select-wrap" }, icon("calendar", 15), sel, icon("chevronDown", 14));
}

// Fixed skeleton: the textarea is never detached, so focus, caret and IME input survive updates.
const headSlot = h("div", { class: "composer-head" });
const thumbSlot = h("div", { class: "thumbs-slot" });
const field = h("div", { class: "composer-field" }, textarea, thumbSlot);
const suggestSlot = h("div", { class: "suggest-slot" });
const errorSlot = h("div", { class: "error-slot" });
const footSlot = h("div", { class: "composer-foot" });
root.append(headSlot, field, suggestSlot, errorSlot, footSlot);

function render() {
  textarea.placeholder = st.kind === "log" ? "What did you eat? Rough is fine, like “2 roti, dal, curd”" : "Ask about your day, your week, or what to eat next";
  headSlot.replaceChildren(
    segmented("Message type", [{ value: "log", label: "Log food" }, { value: "ask", label: "Ask coach" }], st.kind, (k) => { st.kind = k; render(); }),
    dateSelect());
  thumbSlot.replaceChildren(...(st.photos.length
    ? [h("div", { class: "thumbs" }, ...st.photos.map((p, i) => h("figure", { class: "thumb" },
        h("img", { src: p.url, alt: `Attached photo ${i + 1}` }),
        h("button", { type: "button", class: "thumb-x", "aria-label": `Remove photo ${i + 1}`, onclick: () => { URL.revokeObjectURL(p.url); st.photos.splice(i, 1); render(); } }, icon("close", 12)))))]
    : []));
  errorSlot.replaceChildren(...(st.error ? [h("p", { class: "composer-error", role: "alert" }, st.error)] : []));
  update();
}

/** The cheap part, run on every keystroke. */
function update() {
  const empty = textarea.value.trim() === "" && !st.photos.length;
  const canSend = !st.sending && !empty;
  suggestSlot.replaceChildren(...(empty
    ? [h("div", { class: "suggest", role: "list", "aria-label": "Examples" }, ...SUGGEST[st.kind].map((t) =>
        h("button", { type: "button", role: "listitem", class: "suggest-item", onclick: () => { textarea.value = t; autosize(); update(); textarea.focus(); } }, t)))]
    : []));
  footSlot.replaceChildren(
    fileInput,
    button("Photo", { variant: "ghost", size: "sm", icon: "photo", disabled: st.photos.length >= 4 || !!st.sending, onClick: () => fileInput.click(), attrs: { title: "Attach up to 4 photos: plates, labels, a scale" } }),
    h("span", { class: "composer-hint", "aria-live": "polite" }, st.sending || (/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘ ↵ to send" : "Ctrl ↵ to send")),
    button(st.sending ? "Sending" : "Send", { variant: "primary", size: "sm", icon: "send", type: "submit", disabled: !canSend }));
}

async function send() {
  const text = textarea.value.trim();
  if (st.sending || (!text && !st.photos.length)) return;
  st.error = "";
  const date = st.date, time = date === localDate() ? localTime() : "";
  try {
    const paths: string[] = [];
    const stamp = Date.now();
    for (const [n, p] of st.photos.entries()) {
      st.sending = `Uploading photo ${n + 1} of ${st.photos.length}…`; render();
      const { base64 } = await toJpegBase64(p.file);
      const path = `inbox/${date}/${stamp}-${n + 1}.jpg`;
      await store.gh.createFile(path, base64, `inbox: photo for ${date}`);
      paths.push(path);
    }
    st.sending = "Sending…"; render();
    const msg = { text, kind: st.kind, date, time, photos: paths };
    const issue = await store.gh.createIssue(issueTitle(msg), issueBody(msg), ["coach"]);
    store.issues = [issue, ...(store.issues ?? [])];
    textarea.value = "";
    for (const p of st.photos) URL.revokeObjectURL(p.url);
    st.photos = [];
    st.date = localDate();
    st.sending = "";
    autosize();
    render();
    emit();
    onSent(issue);
  } catch (e) {
    st.sending = "";
    st.error = e instanceof Error ? e.message : String(e);
    render();
  }
}

textarea.addEventListener("input", () => { autosize(); update(); });
textarea.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); }
});
fileInput.addEventListener("change", () => {
  for (const f of Array.from(fileInput.files ?? []).slice(0, 4 - st.photos.length)) st.photos.push({ file: f, url: URL.createObjectURL(f) });
  fileInput.value = "";
  render();
});
root.addEventListener("submit", (e) => { e.preventDefault(); void send(); });
// Paste a screenshot of a nutrition label straight in.
root.addEventListener("paste", (e) => {
  const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
  if (!files.length) return;
  for (const f of files.slice(0, 4 - st.photos.length)) st.photos.push({ file: f, url: URL.createObjectURL(f) });
  render();
});

export function composer(opts: { date?: string; kind?: Kind; text?: string } = {}) {
  if (opts.date) st.date = opts.date;
  if (opts.kind) st.kind = opts.kind;
  if (opts.text !== undefined) textarea.value = opts.text;
  render();
  requestAnimationFrame(autosize);
  return root;
}

export const focusComposer = () => requestAnimationFrame(() => textarea.focus());
