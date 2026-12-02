import "./style.css";
import { addDays, localDate, localTime, prettyDate } from "./dates";
import { GitHub, GitHubError, loadSettings, saveSettings, type Comment, type Issue, type Settings } from "./github";
import { toJpegBase64 } from "./image";
import { issueBody, issueTitle, messageText, photoCount, stripSignature, type Kind } from "./message";
import { dayTotals, entryTotals, stats, type DayPoint } from "./nutrition";
import type { DayLog, Entry, Targets, WeighIn } from "./types";

// ---------- tiny DOM helpers (all text goes through textContent) ----------
type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | EventListener> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "function") el.addEventListener(k.replace(/^on/, ""), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const NS = "http://www.w3.org/2000/svg";
function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, text?: string): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}
const g1 = (n: number) => (Math.round(n * 10) / 10).toString();
const g0 = (n: number) => Math.round(n).toLocaleString("en-IN");

// ---------- state ----------
type View = "today" | "coach" | "trends" | "settings";
const VIEWS: View[] = ["today", "coach", "trends", "settings"];
const state = {
  settings: loadSettings(),
  view: "today" as View,
  date: localDate(),
  days: new Map<string, DayLog | null>(),
  targets: undefined as Targets | null | undefined,
  weights: undefined as WeighIn[] | undefined,
  issues: undefined as Issue[] | undefined,
  comments: new Map<number, Comment[]>(),
  error: "",
  kind: "log" as Kind,
  draft: "",
  sendDate: localDate(),
  photos: [] as { file: File; url: string }[],
  sending: "",
};
let gh = new GitHub(state.settings);
const app = document.getElementById("app")!;

function setError(e: unknown) {
  state.error = e instanceof GitHubError || e instanceof Error ? e.message : String(e);
  render();
}

// ---------- data ----------
async function loadDay(date: string, force = false): Promise<DayLog | null> {
  if (!force && state.days.has(date)) return state.days.get(date)!;
  const d = await gh.readJson<DayLog>(`logs/${date}.json`);
  state.days.set(date, d);
  return d;
}
async function loadTargets(force = false) {
  if (force || state.targets === undefined) state.targets = await gh.readJson<Targets>("data/targets.json");
}
async function loadWeights(force = false) {
  if (force || state.weights === undefined) state.weights = (await gh.readJson<WeighIn[]>("data/weights.json")) ?? [];
}
async function loadIssues() {
  state.issues = await gh.listIssues("coach", 20);
  await Promise.all(state.issues.filter((i) => i.comments > 0 && (state.comments.get(i.number)?.length ?? 0) < i.comments)
    .map(async (i) => state.comments.set(i.number, await gh.comments(i.number))));
}

async function refresh(force = false) {
  if (!state.settings.token) { render(); return; }
  state.error = "";
  try {
    if (force) state.days.clear();
    if (state.view === "today") await Promise.all([loadTargets(force), loadDay(state.date, force)]);
    if (state.view === "coach") await loadIssues();
    if (state.view === "trends") await Promise.all([loadTargets(force), loadWeights(force), loadWindow(28, force)]);
  } catch (e) { setError(e); return; }
  render();
}

async function loadWindow(n: number, force: boolean) {
  const today = localDate();
  const from = addDays(today, -(n - 1));
  const files = await gh.listDir("logs");
  const want = files.map((f) => f.name.replace(/\.json$/, "")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= from && d <= today);
  await Promise.all(want.map((d) => loadDay(d, force)));
  for (let i = 0; i < n; i++) { const d = addDays(from, i); if (!want.includes(d) && !state.days.has(d)) state.days.set(d, null); }
}

// ---------- views ----------
function render() {
  const nav = h("nav", { class: "tabs", "aria-label": "Sections" },
    ...VIEWS.map((v) => h("a", { href: `#${v}`, class: v === state.view ? "tab on" : "tab", "aria-current": v === state.view ? "page" : false },
      { today: "Today", coach: "Coach", trends: "Trends", settings: "Settings" }[v])));
  const header = h("header", { class: "top" },
    h("div", { class: "brand" }, h("span", { class: "mark", "aria-hidden": "true" }, "P"), h("span", {}, "Protein Coach")),
    state.settings.token ? h("button", { class: "ghost", onclick: () => void refresh(true), "aria-label": "Refresh" }, "Refresh") : null);
  const body = !state.settings.token && state.view !== "settings" ? viewWelcome()
    : state.view === "today" ? viewToday()
    : state.view === "coach" ? viewCoach()
    : state.view === "trends" ? viewTrends()
    : viewSettings();
  app.replaceChildren(header, state.error ? h("p", { class: "alert", role: "alert" }, state.error) : "", h("main", {}, body), nav);
}

function viewWelcome(): Node {
  return h("section", { class: "card stack" },
    h("h1", {}, "Connect your data"),
    h("p", {}, "This app keeps nothing itself. It reads and writes your private GitHub repo, so it needs a GitHub token once on this device."),
    h("a", { class: "btn", href: "#settings" }, "Open Settings"));
}

function ring(value: number, target: number): SVGSVGElement {
  const r = 52, c = 2 * Math.PI * r, frac = Math.max(0, Math.min(1, target ? value / target : 0));
  const svg = s("svg", { viewBox: "0 0 128 128", class: "ring", role: "img", "aria-label": `Protein ${g1(value)} of ${target} grams` });
  svg.append(s("circle", { cx: 64, cy: 64, r, class: "ring-bg" }));
  svg.append(s("circle", { cx: 64, cy: 64, r, class: value >= target ? "ring-fg hit" : "ring-fg", "stroke-dasharray": `${c * frac} ${c}`, transform: "rotate(-90 64 64)" }));
  svg.append(s("text", { x: 64, y: 62, class: "ring-num" }, `${g0(value)} g`));
  svg.append(s("text", { x: 64, y: 82, class: "ring-sub" }, `of ${target} g`));
  return svg;
}

function bar(label: string, value: number, target: number, unit: string, cls: string): HTMLElement {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const fill = h("div", { class: `bar-fill ${cls}` });
  fill.style.width = `${pct}%`; // CSSOM, not a style attribute, so the CSP allows it
  return h("div", { class: "bar" },
    h("div", { class: "bar-head" }, h("span", {}, label), h("span", { class: "num" }, `${g0(value)} / ${g0(target)} ${unit}`)),
    h("div", { class: "bar-track" }, fill));
}

function viewToday(): Node {
  const t = state.targets, day = state.days.get(state.date), loaded = state.days.has(state.date);
  const tot = dayTotals(day ?? null);
  const isToday = state.date === localDate();
  const dayNav = h("div", { class: "daynav" },
    h("button", { class: "ghost", "aria-label": "Previous day", onclick: () => { state.date = addDays(state.date, -1); void refresh(); } }, "‹"),
    h("h1", {}, prettyDate(state.date)),
    h("button", { class: "ghost", "aria-label": "Next day", disabled: isToday, onclick: () => { state.date = addDays(state.date, 1); void refresh(); } }, "›"));
  if (!loaded || t === undefined) return h("div", { class: "stack" }, dayNav, h("p", { class: "muted" }, "Loading…"));

  const target = t?.protein.targetG ?? 0;
  const left = Math.round(target - tot.proteinG);
  const summary = h("section", { class: "card summary" },
    ring(tot.proteinG, target),
    h("div", { class: "stack-sm grow" },
      h("p", { class: "lead" }, !t ? "Set up your profile with the coach to get targets."
        : left > 0 ? `${left} g protein to go` : "Protein target hit"),
      t ? bar("Calories", tot.kcal, t.kcal, "kcal", "energy") : null,
      t ? bar("Carbs", tot.carbsG, t.carbsG, "g", "carbs") : null,
      t ? bar("Fat", tot.fatG, t.fatG, "g", "fat") : null,
      t ? bar("Fibre", tot.fibreG, t.fibreG, "g", "fibre") : null));

  const meals = (day?.entries ?? []).map(mealCard);
  return h("div", { class: "stack" }, dayNav, summary,
    meals.length ? h("div", { class: "stack" }, ...meals)
      : h("section", { class: "card empty" },
          h("p", {}, isToday ? "Nothing logged yet today." : "Nothing logged on this day."),
          h("a", { class: "btn", href: "#coach", onclick: () => { state.sendDate = state.date; } }, "Tell the coach what you ate")));
}

function mealCard(e: Entry): HTMLElement {
  const m = entryTotals(e);
  return h("article", { class: "card meal" },
    h("div", { class: "meal-head" },
      h("div", {}, h("span", { class: "meal-name" }, e.meal.replace("-", " ")), e.time ? h("span", { class: "muted" }, ` · ${e.time}`) : null),
      h("span", { class: "pill protein" }, `${g1(m.proteinG)} g protein`)),
    h("p", { class: "said" }, `“${e.said}”`),
    h("ul", { class: "items" }, ...e.items.map((i) => h("li", {},
      h("span", { class: `dot ${i.confidence}`, title: `${i.confidence} confidence` }),
      h("span", { class: "grow" }, i.label, h("span", { class: "muted" }, ` · ${i.portionNote}`)),
      h("span", { class: "num" }, `${g1(i.macros.proteinG)} g`)))),
    h("p", { class: "muted small num" }, `${g0(m.kcal)} kcal · carbs ${g1(m.carbsG)} g · fat ${g1(m.fatG)} g · fibre ${g1(m.fibreG)} g`),
    e.assumptions.length ? h("details", {}, h("summary", {}, "Assumptions"), h("ul", { class: "small" }, ...e.assumptions.map((a) => h("li", {}, a)))) : null);
}

function viewCoach(): Node {
  const examples = state.kind === "log"
    ? ["Breakfast: 3 egg omelette, 2 brown bread, chai", "Weight 61.4", "That was 2 rotis, not 3"]
    : ["How am I doing today?", "Week review", "What should I eat for dinner to hit protein?"];
  const ta = h("textarea", { id: "msg", rows: "4", placeholder: state.kind === "log" ? "What did you eat? Rough is fine." : "Ask your coach anything about food or progress.", "aria-label": "Message" }) as HTMLTextAreaElement;
  ta.value = state.draft;
  ta.addEventListener("input", () => { state.draft = ta.value; });
  const file = h("input", { id: "photos", type: "file", accept: "image/*", multiple: true, hidden: true }) as HTMLInputElement;
  file.addEventListener("change", () => {
    for (const f of Array.from(file.files ?? []).slice(0, 4 - state.photos.length)) state.photos.push({ file: f, url: URL.createObjectURL(f) });
    render();
  });
  const dateIn = h("input", { id: "when", type: "date", max: localDate(), "aria-label": "Day this is for" }) as HTMLInputElement;
  dateIn.value = state.sendDate;
  dateIn.addEventListener("change", () => { state.sendDate = dateIn.value || localDate(); });

  const composer = h("section", { class: "card stack-sm composer" },
    h("div", { class: "seg", role: "tablist" },
      ...(["log", "ask"] as Kind[]).map((k) => h("button", { role: "tab", "aria-selected": String(state.kind === k), class: state.kind === k ? "on" : "", onclick: () => { state.kind = k; render(); } }, k === "log" ? "Log food" : "Ask coach"))),
    ta,
    h("div", { class: "chips" }, ...examples.map((x) => h("button", { class: "chip", type: "button", onclick: () => { state.draft = x; render(); } }, x))),
    state.photos.length ? h("div", { class: "thumbs" }, ...state.photos.map((p, i) => h("div", { class: "thumb" },
      h("img", { src: p.url, alt: `Photo ${i + 1}` }),
      h("button", { class: "x", "aria-label": `Remove photo ${i + 1}`, onclick: () => { URL.revokeObjectURL(p.url); state.photos.splice(i, 1); render(); } }, "×")))) : null,
    h("div", { class: "row" },
      file,
      h("button", { class: "ghost", type: "button", disabled: state.photos.length >= 4, onclick: () => file.click() }, "Add photo"),
      h("label", { class: "muted small", for: "when" }, "For"), dateIn,
      h("span", { class: "grow" }),
      h("button", { class: "btn", disabled: !!state.sending, onclick: () => void send() }, state.sending ? "Sending…" : "Send")),
    state.sending ? h("p", { class: "muted small" }, state.sending) : null);

  const list = state.issues === undefined ? h("p", { class: "muted" }, "Loading messages…")
    : !state.issues.length ? h("p", { class: "muted" }, "No messages yet. Your coach's replies will show up here.")
    : h("div", { class: "stack" }, ...state.issues.map(thread));
  return h("div", { class: "stack" }, composer, h("h2", {}, "Conversation"), list);
}

function thread(i: Issue): HTMLElement {
  const replies = state.comments.get(i.number) ?? [];
  const needsReply = i.labels.some((l) => l.name === "needs-reply");
  const status = i.state === "closed" ? ["Done", "ok"] : needsReply ? ["Coach asked a question", "warn"] : ["Waiting for Claude", "wait"];
  const photos = photoCount(i.body);
  const when = new Date(i.created_at);
  return h("article", { class: "thread" },
    h("div", { class: "bubble me" },
      h("p", {}, messageText(i.body)),
      h("p", { class: "meta" }, `${prettyDate(localDate(when))} ${localTime(when)}${photos ? ` · ${photos} photo${photos > 1 ? "s" : ""}` : ""}`)),
    ...replies.map((c) => h("div", { class: "bubble coach" }, h("p", {}, stripSignature(c.body)))),
    h("p", { class: `status ${status[1]}` }, status[0]!,
      status[1] === "wait" ? h("span", { class: "muted" }, " · usually a few minutes") : null));
}

async function send() {
  const text = state.draft.trim();
  if (!text && !state.photos.length) { setError("Write something or add a photo first."); return; }
  state.error = "";
  const date = state.sendDate || localDate();
  const time = date === localDate() ? localTime() : "";
  try {
    const paths: string[] = [];
    const stamp = Date.now();
    for (const [n, p] of state.photos.entries()) {
      state.sending = `Uploading photo ${n + 1} of ${state.photos.length}…`; render();
      const { base64 } = await toJpegBase64(p.file);
      const path = `inbox/${date}/${stamp}-${n + 1}.jpg`;
      await gh.createFile(path, base64, `inbox: photo for ${date}`);
      paths.push(path);
    }
    state.sending = "Sending to your coach…"; render();
    const msg = { text, kind: state.kind, date, time, photos: paths };
    const issue = await gh.createIssue(issueTitle(msg), issueBody(msg), ["coach"]);
    state.issues = [issue, ...(state.issues ?? [])];
    state.draft = "";
    for (const p of state.photos) URL.revokeObjectURL(p.url);
    state.photos = [];
    state.sendDate = localDate();
  } catch (e) {
    state.sending = "";
    setError(e);
    return;
  }
  state.sending = "";
  render();
  schedulePoll();
}

// Poll while a message waits for a reply and the Coach tab is open.
let pollTimer: number | undefined;
function schedulePoll() {
  window.clearTimeout(pollTimer);
  const waiting = state.issues?.some((i) => i.state === "open" && Date.now() - Date.parse(i.created_at) < 6 * 3600e3);
  if (!waiting || state.view !== "coach" || document.hidden) return;
  pollTimer = window.setTimeout(async () => {
    const before = new Map((state.issues ?? []).map((i) => [i.number, i.state + i.comments]));
    try { await loadIssues(); } catch { /* keep the last list; try again next tick */ }
    if ((state.issues ?? []).some((i) => before.get(i.number) !== i.state + i.comments)) {
      state.days.clear(); state.targets = undefined; state.weights = undefined; // a reply usually means new log data
      render();
    }
    schedulePoll();
  }, 15000);
}

function viewTrends(): Node {
  const t = state.targets, weights = state.weights;
  const today = localDate();
  const points: DayPoint[] = [];
  for (let i = 27; i >= 0; i--) { const d = addDays(today, -i); const log = state.days.get(d); points.push({ date: d, logged: !!log?.entries.length, totals: dayTotals(log ?? null) }); }
  if (t === undefined || weights === undefined) return h("p", { class: "muted" }, "Loading…");
  const st = stats(points, t?.protein.minG ?? null);
  const tiles = h("div", { class: "tiles" },
    tile("Avg protein", `${st.avgProteinG} g`, t ? `target ${t.protein.targetG} g` : ""),
    tile("Avg calories", g0(st.avgKcal), t ? `target ${g0(t.kcal)}` : ""),
    tile("Days logged", `${st.loggedDays} / 28`, "last 4 weeks"),
    tile("Protein days", String(st.hitDays), t ? `at least ${t.protein.minG} g` : ""));
  const pc = h("div", { class: "chart" }), kc = h("div", { class: "chart" }), wc = h("div", { class: "chart" });
  requestAnimationFrame(() => {
    bars(pc, points, (p) => p.totals.proteinG, t?.protein.targetG ?? null, "g", "protein", "Protein per day");
    bars(kc, points, (p) => p.totals.kcal, t?.kcal ?? null, "kcal", "energy", "Calories per day");
    weightChart(wc, weights, t?.targetWeightKg ?? null);
  });
  return h("div", { class: "stack" }, h("h1", {}, "Last 4 weeks"), tiles,
    h("section", { class: "card" }, h("h2", {}, "Protein"), pc, h("p", { class: "muted small" }, "Averages count logged days only. Grey stubs are days with nothing logged.")),
    h("section", { class: "card" }, h("h2", {}, "Calories"), kc),
    h("section", { class: "card" }, h("h2", {}, "Weight"), wc, h("p", { class: "muted small" }, "Weigh in 2 to 3 mornings a week, before food. Judge the trend over 2 weeks or more.")));
}

function tile(k: string, v: string, sub: string) {
  return h("div", { class: "tile" }, h("div", { class: "k" }, k), h("div", { class: "v num" }, v), h("div", { class: "muted small" }, sub));
}

function bars(el: HTMLElement, pts: DayPoint[], val: (p: DayPoint) => number, target: number | null, unit: string, cls: string, label: string) {
  const W = Math.max(el.clientWidth, 280), H = 180, m = { t: 16, r: 6, b: 22, l: 34 };
  const max = Math.max(target ?? 0, ...pts.map(val), 1) * 1.15;
  const y = (v: number) => H - m.b - (v / max) * (H - m.t - m.b);
  const bw = (W - m.l - m.r) / pts.length;
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${label} for the last 28 days` });
  for (const f of [0, 0.5, 1]) {
    const v = Math.round((max / 1.15) * f);
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }));
    svg.append(s("text", { x: m.l - 4, y: y(v) + 3, class: "tick", "text-anchor": "end" }, g0(v)));
  }
  pts.forEach((p, i) => {
    const x = m.l + i * bw + bw * 0.15, w = bw * 0.7, v = val(p);
    const r = s("rect", { x, width: w, y: p.logged ? y(v) : y(0) - 2, height: p.logged ? Math.max(y(0) - y(v), 1) : 2, class: p.logged ? `b ${cls}` : "b none" });
    r.append(s("title", {}, `${prettyDate(p.date)}: ${p.logged ? `${g0(v)} ${unit}` : "not logged"}`));
    svg.append(r);
    const end = i === pts.length - 1;
    if (i % 7 === 6 || i === 0) svg.append(s("text", { x: end ? W - m.r : i === 0 ? m.l : x + w / 2, y: H - 6, class: "tick", "text-anchor": end ? "end" : i === 0 ? "start" : "middle" }, new Date(`${p.date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" })));
  });
  if (target) {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(target), y2: y(target), class: "target" }));
    svg.append(s("text", { x: W - m.r, y: y(target) - 4, class: "tick", "text-anchor": "end" }, `target ${g0(target)}`));
  }
  el.replaceChildren(svg);
}

function weightChart(el: HTMLElement, ws: WeighIn[], goal: number | null) {
  if (!ws.length) { el.replaceChildren(h("p", { class: "muted" }, "No weigh-ins yet. Send “weight 61.4” to the coach.")); return; }
  const W = Math.max(el.clientWidth, 280), H = 180, m = { t: 16, r: 10, b: 22, l: 34 };
  const pts = ws.slice(-60);
  const kgs = pts.map((p) => p.kg).concat(goal ? [goal] : []);
  const lo = Math.floor(Math.min(...kgs) - 1), hi = Math.ceil(Math.max(...kgs) + 1);
  const t0 = Date.parse(pts[0]!.date), t1 = Date.parse(pts.at(-1)!.date);
  const pad = t1 === t0 ? 4 * 864e5 : 0;
  const x = (d: string) => m.l + 8 + ((Date.parse(d) - (t0 - pad)) / (t1 + pad - (t0 - pad))) * (W - m.l - m.r - 16);
  const y = (kg: number) => H - m.b - ((kg - lo) / (hi - lo)) * (H - m.t - m.b);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Body weight over time" });
  for (const v of [lo, (lo + hi) / 2, hi]) {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }));
    svg.append(s("text", { x: m.l - 4, y: y(v) + 3, class: "tick", "text-anchor": "end" }, g1(v)));
  }
  if (goal) {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(goal), y2: y(goal), class: "target" }));
    svg.append(s("text", { x: W - m.r, y: y(goal) - 4, class: "tick", "text-anchor": "end" }, `goal ${goal} kg`));
  }
  if (pts.length > 1) svg.append(s("polyline", { points: pts.map((p) => `${x(p.date)},${y(p.kg)}`).join(" "), class: "wline" }));
  for (const p of pts) { const c = s("circle", { cx: x(p.date), cy: y(p.kg), r: 4, class: "wdot" }); c.append(s("title", {}, `${prettyDate(p.date)}: ${p.kg} kg`)); svg.append(c); }
  const last = pts.at(-1)!;
  svg.append(s("text", { x: x(last.date), y: y(last.kg) + 18, class: "tick strong", "text-anchor": pts.length > 1 ? "end" : "middle" }, `${last.kg} kg`));
  svg.append(s("text", { x: m.l + 4, y: H - 6, class: "tick", "text-anchor": "start" }, prettyDate(pts[0]!.date)));
  el.replaceChildren(svg);
}

function viewSettings(): Node {
  const tok = h("input", { id: "token", type: "password", autocomplete: "off", spellcheck: "false", placeholder: "github_pat_…" }) as HTMLInputElement;
  tok.value = state.settings.token;
  const owner = h("input", { id: "owner", autocomplete: "off" }) as HTMLInputElement;
  owner.value = state.settings.owner;
  const repo = h("input", { id: "repo", autocomplete: "off" }) as HTMLInputElement;
  repo.value = state.settings.repo;
  const out = h("p", { class: "muted small", role: "status" });
  const save = async () => {
    const next: Settings = { token: tok.value.trim(), owner: owner.value.trim(), repo: repo.value.trim() };
    out.textContent = "Checking…";
    try {
      const name = await new GitHub(next).ping();
      state.settings = next; saveSettings(next); gh = new GitHub(next);
      state.days.clear(); state.targets = undefined; state.weights = undefined; state.issues = undefined;
      out.textContent = `Connected to ${name}. Saved on this device.`;
    } catch (e) { out.textContent = e instanceof Error ? e.message : String(e); }
  };
  return h("div", { class: "stack" }, h("h1", {}, "Settings"),
    h("section", { class: "card stack-sm" },
      h("label", { for: "token" }, "GitHub token"), tok,
      h("div", { class: "row" }, h("div", { class: "grow stack-sm" }, h("label", { for: "owner" }, "Owner"), owner), h("div", { class: "grow stack-sm" }, h("label", { for: "repo" }, "Data repo"), repo)),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: () => void save() }, "Save and test"),
        state.settings.token ? h("button", { class: "ghost", onclick: () => { state.settings = { ...state.settings, token: "" }; saveSettings(state.settings); gh = new GitHub(state.settings); render(); } }, "Forget token") : null),
      out),
    h("section", { class: "card stack-sm" },
      h("h2", {}, "Make a token (once per device)"),
      h("ol", { class: "small" },
        h("li", {}, "On GitHub: Settings → Developer settings → Fine-grained tokens → Generate new token."),
        h("li", {}, "Repository access: Only select repositories → protein-coach."),
        h("li", {}, "Permissions: Contents → Read and write, Issues → Read and write."),
        h("li", {}, "Pick an expiry, generate, and paste it above.")),
      h("p", { class: "muted small" }, "The token stays in this browser and is only sent to api.github.com. Anyone holding this unlocked device can use it, so pick an expiry and revoke it on GitHub if the device is lost.")),
    h("section", { class: "card stack-sm" },
      h("h2", {}, "How replies work"),
      h("p", { class: "small" }, "Each message becomes an issue in your private repo. A Claude Code scheduled task picks it up, logs your food, and replies there. It runs on your Claude subscription, with no API key.")));
}

// ---------- routing ----------
function route() {
  const v = location.hash.replace("#", "") as View;
  state.view = VIEWS.includes(v) ? v : "today";
  if (state.view === "today" && state.date > localDate()) state.date = localDate();
  render();
  void refresh().then(schedulePoll);
}
window.addEventListener("hashchange", route);
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh().then(schedulePoll); });
route();
