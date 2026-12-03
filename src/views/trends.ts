import { addDays, localDate } from "../dates";
import { dayTotals, stats, type DayPoint } from "../nutrition";
import { emit, loadRange, loadTargets, loadWeights, store, sync } from "../store";
import { empty, segmented, skeleton } from "../ui/components";
import { barChart, rangeDates, weightChart } from "../ui/charts";
import { fmt, h } from "../ui/dom";

type Range = "7" | "14" | "28";
let range: Range = "28";

export const load = (force = false) => sync(() => Promise.all([loadTargets(force), loadWeights(force), loadRange(localDate(), 28, force)]));

export function view(openComposer: () => void): Node {
  const t = store.targets, weights = store.weights;
  const today = localDate();
  const n = Number(range);
  const dates = rangeDates(today, n);
  const head = h("header", { class: "page-head" },
    h("div", {}, h("p", { class: "eyebrow" }, `Last ${n} days`), h("h1", {}, "Trends")),
    segmented("Range", [{ value: "7", label: "7D" }, { value: "14", label: "14D" }, { value: "28", label: "28D" }] as { value: Range; label: string }[], range, (r) => { range = r; emit(); }));

  const ready = t !== undefined && weights !== undefined && dates.every((d) => store.days.has(d));
  if (!ready) {
    return h("div", { class: "page trends" }, head,
      h("div", { class: "kpis" }, ...[0, 1, 2, 3].map(() => h("div", { class: "kpi" }, skeleton(["sk-label", "sk-num"])))),
      h("section", { class: "panel" }, skeleton(["sk-label", "sk-chart"])));
  }

  const points: DayPoint[] = dates.map((d) => { const log = store.days.get(d); return { date: d, logged: !!log?.entries.length, totals: dayTotals(log ?? null) }; });
  const st = stats(points, t?.protein.minG ?? null);
  const prev = rangeDates(addDays(dates[0]!, -1), n).filter((d) => store.days.has(d)).map((d) => ({ date: d, logged: !!store.days.get(d)?.entries.length, totals: dayTotals(store.days.get(d) ?? null) }));
  const prevSt = prev.length === n ? stats(prev, t?.protein.minG ?? null) : null;

  if (!st.loggedDays && !(weights ?? []).length) {
    return h("div", { class: "page trends" }, head, h("section", { class: "panel" }, empty({
      icon: "trends", title: "Trends appear as you log",
      body: "After a few days of meals and a couple of weigh-ins, this shows how steady your protein is and whether your weight is moving with the plan.",
      actions: [h("button", { type: "button", class: "btn btn-primary btn-md", onclick: () => openComposer() }, "Log a meal")],
    })));
  }

  const inRange = (weights ?? []).filter((w) => w.date >= dates[0]! && w.date <= today);
  const latest = (weights ?? []).at(-1);
  const firstIn = inRange[0];
  const wDelta = latest && firstIn && latest.date !== firstIn.date ? latest.kg - firstIn.kg : null;
  const diff = (a: number, b: number) => `${a - b >= 0 ? "+" : "−"}${fmt.int(Math.abs(a - b))}`;

  const kpis = h("div", { class: "kpis" },
    kpi("Avg protein", st.loggedDays ? `${st.avgProteinG}` : "–", "g",
      t && st.loggedDays ? { text: `${diff(st.avgProteinG, t.protein.targetG)} g vs target`, tone: st.avgProteinG >= t.protein.minG ? "ok" : "warn" } : null),
    kpi("On target", `${st.hitDays}`, `/ ${st.loggedDays || 0} days`,
      { text: t ? `≥ ${t.protein.minG} g protein` : "", tone: "muted" }),
    kpi("Avg calories", st.loggedDays ? fmt.int(st.avgKcal) : "–", "kcal",
      t && st.loggedDays ? { text: `${diff(st.avgKcal, t.kcal)} vs target`, tone: Math.abs(st.avgKcal - t.kcal) <= t.kcal * 0.1 ? "ok" : "warn" } : null),
    kpi("Weight", latest ? fmt.one(latest.kg) : "–", "kg",
      wDelta !== null ? { text: `${wDelta >= 0 ? "+" : "−"}${fmt.one(Math.abs(wDelta))} kg in range`, tone: t && Math.sign(wDelta) === Math.sign(t.targetWeightKg - t.weightKg) ? "ok" : "muted" }
        : { text: t ? `Goal ${t.targetWeightKg} kg` : "", tone: "muted" }));

  const logged = points.filter((p) => p.logged).length;
  const coverage = h("p", { class: "coverage" }, h("span", { class: "num" }, `${logged} of ${n}`), " days logged. Averages use logged days only.",
    prevSt && prevSt.loggedDays ? ` Previous ${n} days: ${prevSt.avgProteinG} g protein on average.` : "");

  const pData = points.map((p) => ({ date: p.date, value: p.logged ? p.totals.proteinG : null, detail: p.logged ? [`${fmt.int(p.totals.kcal)} kcal`, t ? (p.totals.proteinG >= t.protein.minG ? "In range" : `${fmt.int(t.protein.minG - p.totals.proteinG)} g under range`) : ""] : [] }));
  const kData = points.map((p) => ({ date: p.date, value: p.logged ? p.totals.kcal : null, detail: p.logged ? [`${fmt.one(p.totals.proteinG)} g protein`] : [] }));

  return h("div", { class: "page trends" }, head, kpis, coverage,
    h("div", { class: "trend-grid" },
      h("section", { class: "panel span-2" },
        h("div", { class: "section-head" }, h("h2", {}, "Protein"), legend(t ? [["band", `Range ${t.protein.minG}–${t.protein.maxG} g`], ["target", `Target ${t.protein.targetG} g`]] : [])),
        barChart({ label: `Protein per day, last ${n} days`, data: pData, tone: "protein", unit: "g protein", target: t?.protein.targetG ?? null, band: t ? [t.protein.minG, t.protein.maxG] : null })),
      h("section", { class: "panel" },
        h("div", { class: "section-head" }, h("h2", {}, "Calories"), legend(t ? [["target", `Target ${fmt.int(t.kcal)}`]] : [])),
        barChart({ label: `Calories per day, last ${n} days`, data: kData, tone: "energy", unit: "kcal", target: t?.kcal ?? null, height: 180 })),
      h("section", { class: "panel" },
        h("div", { class: "section-head" }, h("h2", {}, "Weight"), legend([["line", "Weigh-ins"], ["plan", t ? `Plan ${t.ratePerWeekKg} kg/wk` : "Plan"]])),
        (weights ?? []).length
          ? weightChart({ weights: weights ?? [], goal: t?.targetWeightKg ?? null, ratePerWeekKg: t?.ratePerWeekKg ?? null, from: dates[0]!, to: today })
          : h("p", { class: "muted pad" }, "No weigh-ins yet. Send “weight 61.4” to your coach on 2 or 3 mornings a week."),
        h("p", { class: "chart-note" }, "Weigh in before food, 2 to 3 mornings a week. Judge the trend over two weeks, not single days."))));
}

function kpi(label: string, value: string, unit: string, sub: { text: string; tone: string } | null) {
  return h("div", { class: "kpi" },
    h("p", { class: "label" }, label),
    h("p", { class: "kpi-val" }, h("span", { class: "num" }, value), h("span", { class: "kpi-unit" }, ` ${unit}`)),
    sub?.text ? h("p", { class: `kpi-sub tone-text-${sub.tone}` }, sub.text) : null);
}

function legend(items: [string, string][]) {
  return h("div", { class: "legend" }, ...items.map(([k, t]) => h("span", { class: "lg" }, h("i", { class: `lg-${k}`, "aria-hidden": "true" }), t)));
}
