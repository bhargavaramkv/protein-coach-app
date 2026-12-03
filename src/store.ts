/** App state and data loading. Views read from `store` and re-render when `emit()` fires. */
import { addDays, localDate } from "./dates";
import { GitHub, GitHubError, loadSettings, type Comment, type Issue, type Settings } from "./github";
import type { DayLog, Targets, WeighIn } from "./types";

export type Theme = "system" | "light" | "dark";

export const store = {
  settings: loadSettings(),
  gh: null as unknown as GitHub,
  date: localDate(),
  days: new Map<string, DayLog | null>(),
  targets: undefined as Targets | null | undefined,
  weights: undefined as WeighIn[] | undefined,
  issues: undefined as Issue[] | undefined,
  comments: new Map<number, Comment[]>(),
  logsIndex: undefined as Set<string> | undefined,
  error: "" as string,
  syncing: 0,
  lastSync: null as number | null,
  offline: !navigator.onLine,
};
store.gh = new GitHub(store.settings);

const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = () => { for (const fn of listeners) fn(); };

export function setSettings(s: Settings) {
  store.settings = s;
  store.gh = new GitHub(s);
  clearData();
}

export function clearData() {
  store.days.clear();
  store.targets = undefined;
  store.weights = undefined;
  store.issues = undefined;
  store.comments.clear();
  store.logsIndex = undefined;
}

/** Runs a load with sync bookkeeping; errors land in store.error. */
export async function sync<T>(job: () => Promise<T>): Promise<T | undefined> {
  if (!store.settings.token) return undefined;
  store.syncing++;
  emit();
  try {
    const r = await job();
    store.error = "";
    store.lastSync = Date.now();
    return r;
  } catch (e) {
    store.error = e instanceof GitHubError || e instanceof Error ? e.message : String(e);
    if (e instanceof TypeError) store.error = "Can't reach GitHub. Check your connection.";
    return undefined;
  } finally {
    store.syncing--;
    emit();
  }
}

async function day(date: string, force: boolean) {
  if (!force && store.days.has(date)) return;
  if (store.logsIndex && !store.logsIndex.has(date)) { store.days.set(date, null); return; }
  store.days.set(date, await store.gh.readJson<DayLog>(`logs/${date}.json`));
}

async function index(force: boolean) {
  if (!force && store.logsIndex) return;
  const files = await store.gh.listDir("logs");
  store.logsIndex = new Set(files.map((f) => f.name.replace(/\.json$/, "")).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
}

export async function loadTargets(force = false) {
  if (force || store.targets === undefined) store.targets = await store.gh.readJson<Targets>("data/targets.json");
}
export async function loadWeights(force = false) {
  if (force || store.weights === undefined) store.weights = (await store.gh.readJson<WeighIn[]>("data/weights.json")) ?? [];
}

/** Loads the n days ending at `end` (inclusive). */
export async function loadRange(end: string, n: number, force = false) {
  await index(force);
  const dates = Array.from({ length: n }, (_, i) => addDays(end, -i));
  await Promise.all(dates.map((d) => day(d, force)));
}

export async function loadIssues() {
  const issues = await store.gh.listIssues("coach", 30);
  await Promise.all(issues
    .filter((i) => i.comments > 0 && (store.comments.get(i.number)?.length ?? 0) < i.comments)
    .map(async (i) => store.comments.set(i.number, await store.gh.comments(i.number))));
  store.issues = issues;
}

window.addEventListener("online", () => { store.offline = false; emit(); });
window.addEventListener("offline", () => { store.offline = true; emit(); });
