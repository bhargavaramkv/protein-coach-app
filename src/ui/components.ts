import { h, type Child } from "./dom";
import { icon, type IconName } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function button(label: Child, opts: { variant?: Variant; icon?: IconName; onClick?: (e: MouseEvent) => void; type?: string; disabled?: boolean; size?: "sm" | "md"; attrs?: Record<string, unknown>; kbd?: string } = {}) {
  return h("button", {
    type: opts.type ?? "button", class: `btn btn-${opts.variant ?? "secondary"} btn-${opts.size ?? "md"}`,
    disabled: opts.disabled, onclick: opts.onClick, ...opts.attrs,
  }, opts.icon ? icon(opts.icon, 16) : null, label !== "" ? h("span", {}, label) : null, opts.kbd ? kbd(opts.kbd) : null);
}

export function iconButton(name: IconName, label: string, onClick: (e: MouseEvent) => void, attrs: Record<string, unknown> = {}) {
  return h("button", { type: "button", class: "icon-btn", "aria-label": label, title: label, onclick: onClick, ...attrs }, icon(name, 18));
}

export const kbd = (k: string) => h("kbd", { class: "kbd", "aria-hidden": "true" }, k);

export function segmented<T extends string>(name: string, options: { value: T; label: string }[], value: T, onChange: (v: T) => void) {
  const group = h("div", { class: "seg", role: "radiogroup", "aria-label": name });
  for (const o of options) {
    group.append(h("button", {
      type: "button", role: "radio", "aria-checked": String(o.value === value), class: o.value === value ? "seg-item on" : "seg-item",
      onclick: () => onChange(o.value),
    }, o.label));
  }
  return group;
}

/** Thin meter. `marks` are fractions (0–1+) of the scale where a tick is drawn. */
export function meter(frac: number, tone: string, label: string, marks: number[] = []) {
  const fill = h("div", { class: `meter-fill tone-${tone}` });
  fill.style.setProperty("--v", String(Math.max(0, Math.min(1, frac))));
  const el = h("div", { class: "meter", role: "meter", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(frac * 100)) }, fill);
  for (const m of marks) { const t = h("span", { class: "meter-mark" }); t.style.setProperty("--at", String(Math.min(1, m))); el.append(t); }
  return el;
}

export function skeleton(lines: string[]) {
  return h("div", { class: "skeleton-group", "aria-busy": "true", "aria-label": "Loading" }, ...lines.map((cls) => h("div", { class: `skeleton ${cls}` })));
}

export function banner(tone: "warn" | "danger" | "info", text: string, action?: { label: string; onClick: () => void }) {
  return h("div", { class: `banner banner-${tone}`, role: tone === "info" ? "status" : "alert" },
    icon(tone === "info" ? "sparkle" : "alert", 16),
    h("p", {}, text),
    action ? button(action.label, { variant: "ghost", size: "sm", onClick: action.onClick }) : null);
}

export function empty(opts: { icon: IconName; title: string; body: string; actions?: Node[] }) {
  return h("div", { class: "empty" },
    h("div", { class: "empty-icon" }, icon(opts.icon, 22)),
    h("h3", {}, opts.title),
    h("p", {}, opts.body),
    opts.actions?.length ? h("div", { class: "empty-actions" }, ...opts.actions) : null);
}

export function chip(text: string, tone: "neutral" | "accent" | "warn" | "ok" = "neutral", lead?: Node) {
  return h("span", { class: `chip chip-${tone}` }, lead ?? null, text);
}

// ---------- toasts ----------
let region: HTMLElement | null = null;
export function toast(text: string, action?: { label: string; href?: string; onClick?: () => void }) {
  if (!region) { region = h("div", { class: "toasts", role: "status", "aria-live": "polite" }); document.body.append(region); }
  const t = h("div", { class: "toast" }, icon("check", 16), h("span", {}, text),
    action ? (action.href ? h("a", { href: action.href, class: "toast-action" }, action.label) : h("button", { class: "toast-action", type: "button", onclick: action.onClick }, action.label)) : null);
  region.append(t);
  window.setTimeout(() => { t.classList.add("out"); window.setTimeout(() => t.remove(), 250); }, 4200);
}

/** Relative time for sync and messages: "just now", "4 min ago", "2 h ago". */
export function ago(ms: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
