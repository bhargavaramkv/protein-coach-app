import { s } from "./dom";

/** 20×20 line icons, 1.6 stroke, currentColor. Drawn for this app. */
const P: Record<string, string[]> = {
  today: ["M10 3.5v2M10 14.5v2M3.5 10h2M14.5 10h2M5.4 5.4l1.4 1.4M13.2 13.2l1.4 1.4M5.4 14.6l1.4-1.4M13.2 6.8l1.4-1.4", "M10 7.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z"],
  trends: ["M3.5 16.5h13", "M5.5 13.5v-3M9 13.5V7M12.5 13.5V9.5M16 13.5V4.5"],
  coach: ["M4 5.5A2 2 0 0 1 6 3.5h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-3.5 3v-3H6a2 2 0 0 1-2-2v-6Z", "M7.5 8.5h5"],
  settings: ["M4 6h7M15 6h1M4 14h1M9 14h7", "M13 4.2v3.6M7 12.2v3.6"],
  plus: ["M10 4.5v11M4.5 10h11"],
  send: ["M4 10 16 4l-4.5 12-2-5-5.5-1Z"],
  photo: ["M3.5 6.5a2 2 0 0 1 2-2h1.6l1.2-1.5h3.4l1.2 1.5h1.6a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-7Z", "M10 7.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z"],
  refresh: ["M15.5 8.5A5.6 5.6 0 0 0 5 6.7M4.5 11.5A5.6 5.6 0 0 0 15 13.3", "M5 3.8v2.9h2.9M15 16.2v-2.9h-2.9"],
  chevronLeft: ["M12 5 7 10l5 5"],
  chevronRight: ["M8 5l5 5-5 5"],
  chevronDown: ["M5.5 8 10 12.5 14.5 8"],
  close: ["M5.5 5.5l9 9M14.5 5.5l-9 9"],
  check: ["M4.5 10.5 8 14l7.5-8"],
  calendar: ["M4 6.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z", "M4 8.5h12M7.5 3v3M12.5 3v3"],
  alert: ["M10 4 17 16H3L10 4Z", "M10 8.5v3.5M10 14.2v.1"],
  key: ["M11.5 8.5a3.5 3.5 0 1 1-1 2.4L4 17.5H3v-2l1-1h1.5V13H7l1.4-1.4", "M12.5 6.8h.1"],
  copy: ["M7 7V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 16 5v6a1.5 1.5 0 0 1-1.5 1.5H13", "M4 8.5A1.5 1.5 0 0 1 5.5 7h6A1.5 1.5 0 0 1 13 8.5v6a1.5 1.5 0 0 1-1.5 1.5h-6A1.5 1.5 0 0 1 4 14.5v-6Z"],
  sparkle: ["M10 3.5c.5 3.2 2.3 5 5.5 5.5-3.2.5-5 2.3-5.5 5.5-.5-3.2-2.3-5-5.5-5.5 3.2-.5 5-2.3 5.5-5.5Z"],
  scale: ["M4 5.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z", "M7 8.5a3.5 3.5 0 0 1 6 0M10 8.5l1-1.8"],
  external: ["M8.5 4.5H6a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 6 15.5h8a1.5 1.5 0 0 0 1.5-1.5v-2.5", "M11.5 4.5h4v4M15.5 4.5 9.5 10.5"],
  eye: ["M2.8 10S5.4 5 10 5s7.2 5 7.2 5-2.6 5-7.2 5-7.2-5-7.2-5Z", "M10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"],
  eyeOff: ["M4 4l12 12", "M8.3 5.3A7.6 7.6 0 0 1 10 5c4.6 0 7.2 5 7.2 5a12 12 0 0 1-2 2.6M12.1 14.6A7 7 0 0 1 10 15c-4.6 0-7.2-5-7.2-5a12.4 12.4 0 0 1 2.7-3.1"],
};

export type IconName = keyof typeof P;

export function icon(name: IconName, size = 20, label?: string): SVGSVGElement {
  const svg = s("svg", {
    viewBox: "0 0 20 20", width: size, height: size, fill: "none", stroke: "currentColor",
    "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", class: "icon",
    ...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" }),
  });
  for (const d of P[name]!) svg.append(s("path", { d }));
  return svg;
}

/** The brand mark: a protein ring 3/4 closed. */
export function mark(size = 24): SVGSVGElement {
  const svg = s("svg", { viewBox: "0 0 24 24", width: size, height: size, class: "mark", "aria-hidden": "true" });
  svg.append(s("rect", { width: 24, height: 24, rx: 7, class: "mark-bg" }));
  svg.append(s("circle", { cx: 12, cy: 12, r: 6, class: "mark-track" }));
  svg.append(s("circle", { cx: 12, cy: 12, r: 6, class: "mark-arc", "stroke-dasharray": "28.3 100", transform: "rotate(-90 12 12)" }));
  return svg;
}
