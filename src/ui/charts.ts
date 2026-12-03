/**
 * Interactive SVG charts. Sized from their container, redrawn on resize.
 * Pointer, touch and keyboard (←/→ when focused) all move the same selection, which shows a tooltip.
 */
import { addDays } from "../dates";
import { fmt, h, s } from "./dom";

export interface BarDatum { date: string; value: number | null; detail: string[] }

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const longDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

function frame(label: string) {
  const wrap = h("div", { class: "chart", tabindex: "0", role: "group", "aria-label": `${label}. Use left and right arrow keys to read each day.` });
  const tip = h("div", { class: "chart-tip", role: "status", "aria-live": "polite", hidden: true });
  return { wrap, tip };
}

function niceMax(v: number) {
  if (v <= 0) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function observe(el: HTMLElement, draw: () => void) {
  let w = 0;
  const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; draw(); } });
  ro.observe(el);
  // Stop observing once the chart leaves the page.
  const mo = new MutationObserver(() => { if (!el.isConnected) { ro.disconnect(); mo.disconnect(); } });
  requestAnimationFrame(() => mo.observe(document.body, { childList: true, subtree: true }));
}

export function barChart(opts: { label: string; data: BarDatum[]; tone: string; unit: string; target?: number | null; band?: [number, number] | null; height?: number }) {
  const { wrap, tip } = frame(opts.label);
  let sel = -1;
  const H = opts.height ?? 200, m = { t: 14, r: 8, b: 26, l: 36 };
  const draw = () => {
    const W = Math.max(wrap.clientWidth, 260);
    const max = niceMax(Math.max(opts.target ?? 0, opts.band?.[1] ?? 0, ...opts.data.map((d) => d.value ?? 0)) * 1.08);
    const y = (v: number) => H - m.b - (v / max) * (H - m.t - m.b);
    const step = (W - m.l - m.r) / opts.data.length;
    const bw = Math.max(2, Math.min(28, step * 0.62));
    const cx = (i: number) => m.l + step * i + step / 2;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" });
    for (const f of [0, 0.5, 1]) {
      const v = max * f;
      svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "c-grid" }));
      svg.append(s("text", { x: m.l - 8, y: y(v) + 3.5, class: "c-tick", "text-anchor": "end" }, fmt.int(v)));
    }
    if (opts.band) svg.append(s("rect", { x: m.l, width: W - m.l - m.r, y: y(opts.band[1]), height: y(opts.band[0]) - y(opts.band[1]), class: "c-band" }));
    if (opts.target) svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(opts.target), y2: y(opts.target), class: "c-target" }));
    const hit = opts.band ? opts.band[0] : opts.target ?? Infinity;
    opts.data.forEach((d, i) => {
      if (d.value === null) {
        svg.append(s("rect", { x: cx(i) - bw / 2, y: y(0) - 2, width: bw, height: 2, rx: 1, class: "c-bar-none" }));
      } else {
        const top = y(d.value), hgt = Math.max(1.5, y(0) - top);
        svg.append(s("rect", { x: cx(i) - bw / 2, y: top, width: bw, height: hgt, rx: Math.min(3, bw / 3), class: `c-bar tone-${opts.tone}${d.value >= hit ? " hit" : ""}${i === sel ? " sel" : ""}`, css: { "--i": String(i) } }));
      }
    });
    if (sel >= 0) svg.append(s("line", { x1: cx(sel), x2: cx(sel), y1: m.t, y2: H - m.b, class: "c-cursor" }));
    const every = Math.ceil(opts.data.length / Math.max(2, Math.floor((W - m.l) / 64)));
    opts.data.forEach((d, i) => {
      const last = i === opts.data.length - 1;
      if ((opts.data.length - 1 - i) % every === 0) svg.append(s("text", { x: last ? W - m.r : cx(i), y: H - 7, class: "c-tick", "text-anchor": last ? "end" : "middle" }, shortDate(d.date)));
    });
    wrap.replaceChildren(svg, tip);
    if (sel >= 0) place(cx(sel), y(opts.data[sel]!.value ?? 0), W);
  };
  const place = (x: number, yy: number, W: number) => {
    const d = opts.data[sel]!;
    tip.replaceChildren(h("strong", {}, longDate(d.date)), h("span", { class: "tip-value" }, d.value === null ? "Not logged" : `${fmt.int(d.value)} ${opts.unit}`), ...d.detail.map((t) => h("span", { class: "tip-detail" }, t)));
    tip.hidden = false;
    const tw = tip.offsetWidth || 140;
    tip.style.setProperty("left", `${Math.min(Math.max(x - tw / 2, 0), W - tw)}px`);
    tip.style.setProperty("top", `${Math.max(0, yy - 74)}px`);
  };
  const pick = (clientX: number) => {
    const r = wrap.getBoundingClientRect();
    const step = (r.width - m.l - m.r) / opts.data.length;
    const i = Math.floor((clientX - r.left - m.l) / step);
    const next = Math.max(0, Math.min(opts.data.length - 1, i));
    if (next !== sel) { sel = next; draw(); }
  };
  wrap.addEventListener("pointermove", (e) => pick(e.clientX));
  wrap.addEventListener("pointerdown", (e) => pick(e.clientX));
  wrap.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { sel = -1; draw(); } });
  wrap.addEventListener("blur", () => { sel = -1; draw(); });
  wrap.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    sel = sel < 0 ? opts.data.length - 1 : Math.max(0, Math.min(opts.data.length - 1, sel + (e.key === "ArrowRight" ? 1 : -1)));
    draw();
  });
  observe(wrap, draw);
  return wrap;
}

export interface WeightOpts { weights: { date: string; kg: number }[]; goal: number | null; ratePerWeekKg: number | null; from: string; to: string }

/** Weight dots and line over [from, to], the goal line, and the plan: the planned rate from the first weigh-in. */
export function weightChart(o: WeightOpts) {
  const { wrap, tip } = frame("Body weight against your goal and plan");
  const pts = o.weights.filter((w) => w.date >= o.from && w.date <= o.to);
  const before = o.weights.filter((w) => w.date < o.from).at(-1);
  const series = before ? [before, ...pts] : pts;
  const start = o.weights[0];
  let sel = -1;
  const H = 200, m = { t: 14, r: 12, b: 26, l: 40 };
  const t0 = Date.parse(o.from), t1 = Date.parse(o.to);
  const planAt = (d: string) => {
    if (!start || !o.goal || !o.ratePerWeekKg) return null;
    const days = (Date.parse(d) - Date.parse(start.date)) / 864e5;
    const dir = Math.sign(o.goal - start.kg);
    const v = start.kg + dir * (o.ratePerWeekKg / 7) * days;
    return dir > 0 ? Math.min(v, o.goal) : Math.max(v, o.goal);
  };
  const draw = () => {
    const W = Math.max(wrap.clientWidth, 260);
    const planA = planAt(o.from), planB = planAt(o.to);
    const vals = series.map((p) => p.kg).concat(o.goal ? [o.goal] : [], planA ?? [], planB ?? []);
    const lo = Math.floor(Math.min(...vals) - 0.6), hi = Math.ceil(Math.max(...vals) + 0.6);
    const x = (d: string) => m.l + ((Math.max(Date.parse(d), t0) - t0) / Math.max(t1 - t0, 1)) * (W - m.l - m.r);
    const y = (kg: number) => H - m.b - ((kg - lo) / Math.max(hi - lo, 1)) * (H - m.t - m.b);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" });
    const ticks = hi - lo <= 4 ? 1 : Math.ceil((hi - lo) / 4);
    for (let v = lo; v <= hi; v += ticks) {
      svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "c-grid" }));
      svg.append(s("text", { x: m.l - 8, y: y(v) + 3.5, class: "c-tick", "text-anchor": "end" }, `${v}`));
    }
    if (o.goal) {
      svg.append(s("line", { x1: m.l, x2: W - m.r, y1: y(o.goal), y2: y(o.goal), class: "c-target" }));
      svg.append(s("text", { x: W - m.r, y: y(o.goal) - 6, class: "c-tick c-strong", "text-anchor": "end" }, `Goal ${o.goal} kg`));
    }
    if (planA !== null && planB !== null && start && start.date <= o.to) {
      const a = start.date > o.from ? start.date : o.from;
      svg.append(s("line", { x1: x(a), y1: y(planAt(a)!), x2: x(o.to), y2: y(planB), class: "c-plan" }));
    }
    if (series.length > 1) svg.append(s("polyline", { points: series.map((p) => `${x(p.date)},${y(p.kg)}`).join(" "), class: "c-line" }));
    pts.forEach((p, i) => svg.append(s("circle", { cx: x(p.date), cy: y(p.kg), r: i === sel ? 5 : 3.5, class: i === sel ? "c-dot sel" : "c-dot" })));
    for (const d of [o.from, o.to]) svg.append(s("text", { x: d === o.to ? W - m.r : m.l, y: H - 7, class: "c-tick", "text-anchor": d === o.to ? "end" : "start" }, shortDate(d)));
    wrap.replaceChildren(svg, tip);
    if (sel >= 0) {
      const p = pts[sel]!, plan = planAt(p.date);
      tip.replaceChildren(h("strong", {}, longDate(p.date)), h("span", { class: "tip-value" }, `${fmt.one(p.kg)} kg`));
      if (plan !== null) tip.append(h("span", { class: "tip-detail" }, `Plan ${fmt.one(plan)} kg (${p.kg - plan >= 0 ? "+" : "−"}${fmt.one(Math.abs(p.kg - plan))})`));
      tip.hidden = false;
      const tw = tip.offsetWidth || 140;
      tip.style.setProperty("left", `${Math.min(Math.max(x(p.date) - tw / 2, 0), W - tw)}px`);
      tip.style.setProperty("top", `${Math.max(0, y(p.kg) - 74)}px`);
    }
  };
  const pick = (clientX: number) => {
    if (!pts.length) return;
    const r = wrap.getBoundingClientRect(), W = r.width;
    const t = t0 + ((clientX - r.left - m.l) / (W - m.l - m.r)) * (t1 - t0);
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(Date.parse(p.date) - t) < Math.abs(Date.parse(pts[best]!.date) - t)) best = i; });
    if (best !== sel) { sel = best; draw(); }
  };
  wrap.addEventListener("pointermove", (e) => pick(e.clientX));
  wrap.addEventListener("pointerdown", (e) => pick(e.clientX));
  wrap.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { sel = -1; draw(); } });
  wrap.addEventListener("blur", () => { sel = -1; draw(); });
  wrap.addEventListener("keydown", (e) => {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || !pts.length) return;
    e.preventDefault();
    sel = sel < 0 ? pts.length - 1 : Math.max(0, Math.min(pts.length - 1, sel + (e.key === "ArrowRight" ? 1 : -1)));
    draw();
  });
  observe(wrap, draw);
  return wrap;
}

export const rangeDates = (end: string, n: number) => Array.from({ length: n }, (_, i) => addDays(end, -(n - 1 - i)));
