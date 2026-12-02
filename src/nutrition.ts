import type { DayLog, Entry, Macros } from "./types";

const zero = (): Macros => ({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fibreG: 0 });
const r1 = (n: number) => Math.round(n * 10) / 10;

export function sum(list: Macros[]): Macros {
  const t = list.reduce((a, m) => ({
    kcal: a.kcal + m.kcal, proteinG: a.proteinG + m.proteinG, carbsG: a.carbsG + m.carbsG,
    fatG: a.fatG + m.fatG, fibreG: a.fibreG + m.fibreG,
  }), zero());
  return { kcal: Math.round(t.kcal), proteinG: r1(t.proteinG), carbsG: r1(t.carbsG), fatG: r1(t.fatG), fibreG: r1(t.fibreG) };
}

export const entryTotals = (e: Entry) => sum(e.items.map((i) => i.macros));
export const dayTotals = (d: DayLog | null) => (d ? sum(d.entries.map(entryTotals)) : zero());

export interface DayPoint { date: string; logged: boolean; totals: Macros }

export function stats(points: DayPoint[], minProteinG: number | null) {
  const logged = points.filter((p) => p.logged);
  const avg = (f: (m: Macros) => number) => (logged.length ? Math.round(logged.reduce((a, p) => a + f(p.totals), 0) / logged.length) : 0);
  return {
    loggedDays: logged.length,
    avgProteinG: avg((m) => m.proteinG),
    avgKcal: avg((m) => m.kcal),
    hitDays: minProteinG === null ? 0 : logged.filter((p) => p.totals.proteinG >= minProteinG).length,
  };
}
