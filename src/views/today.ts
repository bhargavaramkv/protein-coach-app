import { addDays, localDate, prettyDate } from "../dates";
import { dayTotals, entryTotals } from "../nutrition";
import { emit, loadRange, loadTargets, store, sync } from "../store";
import type { Entry, Targets } from "../types";
import { button, chip, empty, meter, skeleton } from "../ui/components";
import { fmt, h, s } from "../ui/dom";
import { icon } from "../ui/icons";

const open = new Set<string>(); // expanded meals, kept across re-renders
const MEAL_ORDER = ["breakfast", "pre-workout", "lunch", "snack", "post-workout", "dinner", "other"];

export function load(force = false) {
  const end = stripEnd();
  return sync(() => Promise.all([loadTargets(force), loadRange(end, 7, force)]));
}

/** The strip shows the 7 days ending today, or ending at the selected day if it's older. */
function stripEnd() {
  const today = localDate();
  return store.date >= addDays(today, -6) ? today : store.date;
}

export function go(date: string) {
  const today = localDate();
  store.date = date > today ? today : date;
  emit();
  void load();
}

export function view(openComposer: (date: string) => void): Node {
  const t = store.targets;
  const date = store.date;
  const loaded = store.days.has(date) && t !== undefined;
  const header = h("header", { class: "page-head" },
    h("div", {},
      h("p", { class: "eyebrow" }, new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })),
      h("h1", {}, prettyDate(date))),
    h("div", { class: "page-actions" },
      date !== localDate() ? button("Today", { variant: "ghost", size: "sm", onClick: () => go(localDate()) }) : null,
      button("Log meal", { variant: "primary", size: "sm", icon: "plus", onClick: () => openComposer(date), kbd: "L", attrs: { class: "btn btn-primary btn-sm only-wide" } })));

  if (!loaded) {
    return h("div", { class: "page today" }, header, weekStrip(t ?? null),
      h("div", { class: "today-grid" },
        h("div", { class: "col" }, h("section", { class: "panel hero" }, skeleton(["sk-label", "sk-hero", "sk-bar", "sk-line"])), h("section", { class: "panel" }, skeleton(["sk-line", "sk-line", "sk-line"]))),
        h("div", { class: "col" }, h("section", { class: "panel" }, skeleton(["sk-row", "sk-row", "sk-row"])))));
  }

  const day = store.days.get(date) ?? null;
  const entries = sortEntries(day?.entries ?? []);
  return h("div", { class: "page today" }, header, weekStrip(t ?? null),
    h("div", { class: "today-grid" },
      h("div", { class: "col" }, hero(entries, t ?? null), macros(dayTotals(day), t ?? null)),
      h("div", { class: "col" }, timeline(entries, date, openComposer))));
}

function sortEntries(es: Entry[]) {
  return [...es].sort((a, b) => (a.time && b.time ? a.time.localeCompare(b.time) : MEAL_ORDER.indexOf(a.meal) - MEAL_ORDER.indexOf(b.meal)));
}

function weekStrip(t: Targets | null) {
  const end = stripEnd(), today = localDate();
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  const strip = h("nav", { class: "week", "aria-label": "Choose a day" },
    h("button", { type: "button", class: "week-step", "aria-label": "Earlier week", onclick: () => go(addDays(days[0]!, -1)) }, icon("chevronLeft", 16)));
  for (const d of days) {
    const log = store.days.get(d);
    const p = log ? dayTotals(log).proteinG : 0;
    const frac = t ? Math.min(1, p / t.protein.targetG) : 0;
    const state = !store.days.has(d) ? "unknown" : !log?.entries.length ? "none" : t && p >= t.protein.minG ? "hit" : "part";
    const r = 9, c = 2 * Math.PI * r;
    const ring = s("svg", { viewBox: "0 0 24 24", width: 24, height: 24, class: `week-ring ${state}`, "aria-hidden": "true" },
      s("circle", { cx: 12, cy: 12, r, class: "wr-track" }),
      state === "part" || state === "hit" ? s("circle", { cx: 12, cy: 12, r, class: "wr-arc", "stroke-dasharray": `${c * frac} ${c}`, transform: "rotate(-90 12 12)" }) : null);
    const wd = new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short" });
    const label = `${prettyDate(d)}: ${state === "none" ? "nothing logged" : state === "unknown" ? "" : `${fmt.int(p)} g protein`}`;
    strip.append(h("button", {
      type: "button", class: `week-day${d === store.date ? " on" : ""}${d === today ? " is-today" : ""}`, "aria-pressed": String(d === store.date), "aria-label": label,
      onclick: () => go(d),
    }, h("span", { class: "wd" }, wd.slice(0, 3)), ring, h("span", { class: "dn" }, d.slice(8).replace(/^0/, ""))));
  }
  strip.append(h("button", { type: "button", class: "week-step", "aria-label": "Later week", disabled: end >= today, onclick: () => go(addDays(end, 7)) }, icon("chevronRight", 16)));
  return strip;
}

function hero(entries: Entry[], t: Targets | null) {
  const total = entries.reduce((a, e) => a + entryTotals(e).proteinG, 0);
  if (!t) {
    return h("section", { class: "panel hero" },
      h("p", { class: "label" }, "Protein"),
      h("div", { class: "hero-num" }, h("span", { class: "big" }, fmt.int(total)), h("span", { class: "unit" }, "g")),
      h("p", { class: "muted" }, "No targets yet. Send your height, weight and goal to the coach to set them."));
  }
  const target = t.protein.targetG, scale = Math.max(t.protein.maxG, total) * 1.02;
  const left = target - total;
  const status = total >= t.protein.maxG ? chip("Above range", "warn") : left <= 0 ? chip("Target hit", "ok", icon("check", 12)) : total >= t.protein.minG ? chip("In range", "ok") : chip(`${fmt.int(left)} g to go`, "accent");

  const bar = h("div", { class: "pbar", role: "img", "aria-label": `${fmt.one(total)} of ${target} grams protein, ${entries.length} meals` });
  for (const e of entries) {
    const g = entryTotals(e).proteinG;
    if (g <= 0) continue;
    const seg = h("span", { class: "pbar-seg", title: `${cap(e.meal)}: ${fmt.one(g)} g` });
    seg.style.setProperty("--w", String(g / scale));
    bar.append(seg);
  }
  const mark = (v: number, cls: string, label: string) => { const m = h("span", { class: `pbar-mark ${cls}`, "aria-hidden": "true" }, h("span", {}, label)); m.style.setProperty("--at", String(v / scale)); return m; };
  bar.append(mark(t.protein.minG, "min", `${t.protein.minG}`), mark(target, "target", `${target}`));

  return h("section", { class: "panel hero" },
    h("div", { class: "hero-top" }, h("p", { class: "label" }, "Protein"), status),
    h("div", { class: "hero-num" },
      h("span", { class: "big num" }, fmt.int(total)),
      h("span", { class: "of" }, `/ ${target} g`)),
    bar,
    h("p", { class: "hero-foot" },
      h("span", {}, `Range ${t.protein.minG}–${t.protein.maxG} g`),
      h("span", { class: "sep", "aria-hidden": "true" }, "·"),
      h("span", {}, `${entries.length} ${entries.length === 1 ? "meal" : "meals"}`)));
}

function macros(tot: ReturnType<typeof dayTotals>, t: Targets | null) {
  const rows: [string, number, number | null, string, string][] = [
    ["Calories", tot.kcal, t?.kcal ?? null, "kcal", "energy"],
    ["Carbs", tot.carbsG, t?.carbsG ?? null, "g", "carbs"],
    ["Fat", tot.fatG, t?.fatG ?? null, "g", "fat"],
    ["Fibre", tot.fibreG, t?.fibreG ?? null, "g", "fibre"],
  ];
  return h("section", { class: "panel macros", "aria-label": "Calories and macros" },
    ...rows.map(([name, v, target, unit, tone]) => h("div", { class: "macro" },
      h("div", { class: "macro-top" }, h("span", { class: `macro-name dot-${tone}` }, name), h("span", { class: "macro-left num" }, target ? `${fmt.int(Math.max(0, target - v))} left` : "")),
      h("div", { class: "macro-val num" }, h("strong", {}, fmt.int(v)), h("span", {}, target ? ` / ${fmt.int(target)} ${unit}` : ` ${unit}`)),
      meter(target ? v / target : 0, tone, `${name} ${fmt.int(v)} of ${target ?? "?"} ${unit}`))));
}

function timeline(entries: Entry[], date: string, openComposer: (date: string) => void) {
  const head = h("div", { class: "section-head" },
    h("h2", {}, "Meals"),
    button("Add", { variant: "ghost", size: "sm", icon: "plus", onClick: () => openComposer(date) }));
  if (!entries.length) {
    return h("section", { class: "panel meals" }, head,
      empty({
        icon: "coach",
        title: date === localDate() ? "Nothing logged yet" : "Nothing logged this day",
        body: "Tell your coach what you ate, in your own words or with a photo. It works out the protein and fills this in.",
        actions: [button("Log a meal", { variant: "primary", icon: "plus", onClick: () => openComposer(date) })],
      }));
  }
  const list = h("ol", { class: "tl" });
  entries.forEach((e, i) => {
    const key = `${date}:${i}:${e.said}`;
    const m = entryTotals(e);
    const isOpen = open.has(key);
    const rough = e.items.some((it) => it.confidence === "low");
    const detailId = `meal-${i}`;
    list.append(h("li", { class: `tl-item${isOpen ? " open" : ""}` },
      h("div", { class: "tl-time num" }, e.time ?? ""),
      h("div", { class: "tl-dot", "aria-hidden": "true" }),
      h("div", { class: "tl-body" },
        h("button", { type: "button", class: "tl-head", "aria-expanded": String(isOpen), "aria-controls": detailId, onclick: () => { if (isOpen) open.delete(key); else open.add(key); emit(); } },
          h("span", { class: "tl-title" }, h("span", { class: "tl-meal" }, cap(e.meal)), rough ? h("span", { class: "rough", title: "Includes a rough estimate" }, "≈") : null),
          h("span", { class: "tl-said" }, e.said),
          h("span", { class: "tl-nums" }, h("strong", { class: "num" }, `${fmt.one(m.proteinG)} g`), h("span", { class: "num muted" }, `${fmt.int(m.kcal)} kcal`)),
          h("span", { class: "tl-chev" }, icon("chevronDown", 16))),
        isOpen ? h("div", { class: "tl-detail", id: detailId },
          h("table", { class: "items" },
            h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Item"), h("th", { scope: "col", class: "r" }, "Protein"), h("th", { scope: "col", class: "r" }, "kcal"))),
            h("tbody", {}, ...e.items.map((it) => h("tr", {},
              h("td", {}, h("span", { class: `conf conf-${it.confidence}`, title: `${cap(it.confidence)} confidence`, "aria-label": `${it.confidence} confidence` }),
                h("span", { class: "it-label" }, it.label), h("span", { class: "it-portion" }, it.portionNote)),
              h("td", { class: "r num" }, `${fmt.one(it.macros.proteinG)} g`),
              h("td", { class: "r num" }, fmt.int(it.macros.kcal)))))),
          h("p", { class: "tl-macros num" }, `Carbs ${fmt.one(m.carbsG)} g · Fat ${fmt.one(m.fatG)} g · Fibre ${fmt.one(m.fibreG)} g`),
          e.assumptions.length ? h("div", { class: "assume" }, h("p", { class: "label" }, "Assumed"), h("ul", {}, ...e.assumptions.map((a) => h("li", {}, a)))) : null) : null)));
  });
  return h("section", { class: "panel meals" }, head, list);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace("-", " ");
