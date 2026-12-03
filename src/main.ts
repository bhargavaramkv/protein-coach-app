import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/jetbrains-mono";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/app.css";
import { addDays, localDate } from "./dates";
import { clearData, emit, loadIssues, store, subscribe, sync } from "./store";
import { ago, banner, kbd, toast } from "./ui/components";
import { composer, focusComposer, setOnSent } from "./ui/composer";
import { h, reducedMotion } from "./ui/dom";
import { icon, mark, type IconName } from "./ui/icons";
import * as coach from "./views/coach";
import * as settings from "./views/settings";
import * as today from "./views/today";
import * as trends from "./views/trends";

type Route = "today" | "trends" | "coach" | "settings";
const ROUTES: { id: Route; label: string; icon: IconName; key: string }[] = [
  { id: "today", label: "Today", icon: "today", key: "1" },
  { id: "trends", label: "Trends", icon: "trends", key: "2" },
  { id: "coach", label: "Coach", icon: "coach", key: "3" },
  { id: "settings", label: "Settings", icon: "settings", key: "4" },
];
let route: Route = "today";

settings.applyTheme(settings.loadTheme());

// ---------- shell (built once) ----------
const navLinks = new Map<Route, HTMLAnchorElement[]>();
const link = (r: (typeof ROUTES)[number], cls: string, withKbd: boolean) => {
  const a = h("a", { href: `#${r.id}`, class: cls }, icon(r.icon, 18), h("span", {}, r.label), withKbd ? kbd(r.key) : null);
  navLinks.set(r.id, [...(navLinks.get(r.id) ?? []), a]);
  return a;
};
const syncLabel = h("span", { class: "sync-label" });
const syncBtn = () => h("button", { type: "button", class: "icon-btn sync-btn", "aria-label": "Refresh from GitHub", title: "Refresh (R)", onclick: () => void refresh(true) }, icon("refresh", 17));
const sideSync = syncBtn(), topSync = syncBtn();

const sidebar = h("aside", { class: "sidebar", "aria-label": "Main" },
  h("a", { class: "brand", href: "#today" }, mark(24), h("span", {}, "Protein Coach")),
  h("nav", { class: "side-nav" }, ...ROUTES.map((r) => link(r, "side-link", true))),
  h("div", { class: "side-foot" },
    h("button", { type: "button", class: "btn btn-primary btn-md side-log", onclick: () => openComposer() }, icon("plus", 16), h("span", {}, "Log meal"), kbd("L")),
    h("div", { class: "sync" }, sideSync, syncLabel)));
const topTitle = h("span", { class: "top-title" });
const topbar = h("header", { class: "topbar" }, h("a", { class: "brand", href: "#today", "aria-label": "Protein Coach, today" }, mark(26)), topTitle, topSync);
const bannerSlot = h("div", { class: "banner-slot" });
const main = h("main", { id: "main", tabindex: "-1" });
const tabbar = h("nav", { class: "tabbar", "aria-label": "Main" },
  link(ROUTES[0]!, "tab", false), link(ROUTES[1]!, "tab", false),
  h("button", { type: "button", class: "tab-log", "aria-label": "Log a meal", onclick: () => openComposer() }, icon("plus", 22)),
  link(ROUTES[2]!, "tab", false), link(ROUTES[3]!, "tab", false));
const skip = h("a", { class: "skip", href: "#main", onclick: (e: Event) => { e.preventDefault(); main.focus(); } }, "Skip to content");

// Quick-log sheet (a modal dialog: focus trap, Esc and backdrop for free).
const sheetBody = h("div", { class: "sheet-body" });
const sheet = h("dialog", { class: "sheet", "aria-labelledby": "sheet-title" },
  h("div", { class: "sheet-head" }, h("h2", { id: "sheet-title" }, "Log with your coach"),
    h("button", { type: "button", class: "icon-btn", "aria-label": "Close", onclick: () => sheet.close() }, icon("close", 18))),
  sheetBody) as HTMLDialogElement;
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
sheet.addEventListener("close", () => { if (route === "coach") renderMain(); });

document.getElementById("app")!.replaceChildren(skip, h("div", { class: "shell" }, sidebar, h("div", { class: "content" }, topbar, bannerSlot, main), tabbar), sheet);

function openComposer(date?: string) {
  if (!store.settings.token) { location.hash = "#settings"; return; }
  if (route === "coach") { composer({ date }); focusComposer(); return; }
  sheetBody.replaceChildren(composer({ date: date ?? (route === "today" ? store.date : undefined) }));
  sheet.showModal();
  focusComposer();
}

setOnSent(() => {
  if (sheet.open) sheet.close();
  if (route !== "coach") toast("Sent to your coach", { label: "View", href: "#coach" }); // on Coach the thread shows it
  schedulePoll(true);
});

// ---------- rendering ----------
function renderChrome() {
  for (const [id, links] of navLinks) for (const a of links) { a.classList.toggle("on", id === route); if (id === route) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
  const busy = store.syncing > 0;
  for (const b of [sideSync, topSync]) b.classList.toggle("spin", busy);
  syncLabel.textContent = !store.settings.token ? "Not connected" : store.offline ? "Offline" : busy ? "Syncing…" : store.lastSync ? `Synced ${ago(store.lastSync)}` : "";
  // Pages carry their own heading; only Coach (a full-height thread) has none.
  topTitle.textContent = route === "coach" ? "Coach" : "Protein Coach";
  const showBanner = store.error && store.settings.token && route !== "coach";
  bannerSlot.replaceChildren(...(showBanner ? [banner("danger", store.error, { label: "Retry", onClick: () => void refresh(true) })] : store.offline ? [banner("warn", "You're offline. Showing what was loaded; sending will work when you're back.")] : []));
  document.title = `${ROUTES.find((r) => r.id === route)!.label} · Protein Coach`;
}

function viewFor(r: Route): Node {
  if (!store.settings.token && r !== "settings") return settings.welcome();
  if (r === "today") return today.view(openComposer);
  if (r === "trends") return trends.view(() => openComposer());
  if (r === "coach") return coach.view();
  return settings.view();
}

let mainRoute: Route | null = null;
function renderMain() {
  // Don't rebuild the page under someone typing in it.
  // The coach thread updates on its own, leaving the docked composer alone.
  if (route === "coach" && mainRoute === "coach") { coach.renderThread(); return; }
  const a = document.activeElement;
  if (mainRoute === route && a instanceof HTMLElement && main.contains(a) && a.matches("input, textarea, select")) return;
  const fresh = mainRoute !== route;
  main.classList.toggle("enter", fresh && !reducedMotion());
  main.replaceChildren(viewFor(route));
  mainRoute = route;
}

subscribe(() => { renderChrome(); renderMain(); });

function load(r: Route, force = false) {
  if (!store.settings.token) return Promise.resolve();
  if (r === "today") return today.load(force);
  if (r === "trends") return trends.load(force);
  if (r === "coach") return coach.load();
  return Promise.resolve();
}

async function refresh(force = false) {
  if (force) clearData();
  emit();
  await load(route, force);
}

function onRoute() {
  const next = (location.hash.slice(1) as Route) || "today";
  const r = ROUTES.some((x) => x.id === next) ? next : "today";
  const go = () => { route = r; mainRoute = null; window.scrollTo({ top: 0 }); renderChrome(); renderMain(); };
  const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
  if (vt && !reducedMotion() && mainRoute !== null) vt.call(document, go); else go();
  void load(r)
    .then(() => (store.settings.token && store.issues === undefined ? sync(loadIssues) : undefined))
    .then(() => schedulePoll());
}
window.addEventListener("hashchange", onRoute);

// ---------- replies: poll while a message waits, on any screen ----------
let pollTimer: number | undefined;
function schedulePoll(soon = false) {
  window.clearTimeout(pollTimer);
  if (!store.settings.token) return;
  const waiting = store.issues?.some((i) => i.state === "open" && Date.now() - Date.parse(i.created_at) < 12 * 3600e3);
  if (!waiting && !soon) return;
  pollTimer = window.setTimeout(async () => {
    if (document.hidden) { schedulePoll(); return; }
    const before = new Map((store.issues ?? []).map((i) => [i.number, `${i.state}:${i.comments}`]));
    await sync(loadIssues);
    const changed = (store.issues ?? []).filter((i) => before.has(i.number) && before.get(i.number) !== `${i.state}:${i.comments}`);
    if (changed.length) {
      // A reply usually means new log data: drop cached days and targets, then reload this screen.
      clearDataKeepIssues();
      if (route !== "coach") toast("Your coach replied", { label: "Open", href: "#coach" });
      await load(route);
    }
    schedulePoll();
  }, soon ? 8000 : 15000);
}
function clearDataKeepIssues() {
  const issues = store.issues, comments = new Map(store.comments);
  clearData();
  store.issues = issues;
  store.comments = comments;
}

// ---------- keyboard ----------
document.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || sheet.open) return;
  const t = e.target as HTMLElement;
  if (t.matches("input, textarea, select, [contenteditable]") || t.closest(".chart")) return;
  const r = ROUTES.find((x) => x.key === e.key);
  if (r) { location.hash = `#${r.id}`; return; }
  if (e.key === "l" || e.key === "L" || e.key === "n") { e.preventDefault(); openComposer(); return; }
  if (e.key === "r" || e.key === "R") { void refresh(true); return; }
  if (route === "today" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
    const next = addDays(store.date, e.key === "ArrowLeft" ? -1 : 1);
    if (next <= localDate()) today.go(next);
  }
});

document.addEventListener("visibilitychange", () => { if (!document.hidden && store.settings.token) void sync(loadIssues).then(() => schedulePoll()); });
window.setInterval(renderChrome, 30000); // keeps "Synced n min ago" honest

onRoute();
