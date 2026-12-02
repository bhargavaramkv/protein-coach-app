/** Minimal GitHub REST client for the private data repo. The token never leaves this device except to api.github.com. */

export interface Settings { token: string; owner: string; repo: string }

const KEY = "protein-coach.settings";
export const DEFAULTS: Settings = { token: "", owner: "bhargavaramkv", repo: "protein-coach" };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: settings last for this tab only */ }
}

export class GitHubError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface Issue {
  number: number; title: string; body: string | null; state: "open" | "closed";
  created_at: string; updated_at: string; comments: number; html_url: string;
  labels: { name: string }[]; user: { login: string };
}
export interface Comment { id: number; body: string; created_at: string; user: { login: string } }

export class GitHub {
  constructor(private s: Settings) {}

  private url(path: string) { return `https://api.github.com/repos/${this.s.owner}/${this.s.repo}${path}`; }

  private async req(path: string, init: RequestInit = {}, accept = "application/vnd.github+json"): Promise<Response> {
    if (!this.s.token) throw new GitHubError(0, "Add your GitHub token in Settings.");
    const res = await fetch(this.url(path), {
      ...init,
      cache: "no-store",
      headers: {
        Accept: accept,
        Authorization: `Bearer ${this.s.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    if (!res.ok && res.status !== 404) {
      const msg =
        res.status === 401 ? "GitHub rejected the token. Check it in Settings."
        : res.status === 403 ? "The token can't do this. It needs Contents and Issues (read and write) on the data repo."
        : `GitHub error ${res.status}`;
      throw new GitHubError(res.status, msg);
    }
    return res;
  }

  /** Parsed JSON file from the repo, or null if it doesn't exist. */
  async readJson<T>(path: string): Promise<T | null> {
    const res = await this.req(`/contents/${path}`, {}, "application/vnd.github.raw+json");
    if (res.status === 404) return null;
    return (await res.json()) as T;
  }

  async listDir(path: string): Promise<{ name: string; path: string; sha: string }[]> {
    const res = await this.req(`/contents/${path}`);
    if (res.status === 404) return [];
    return (await res.json()) as { name: string; path: string; sha: string }[];
  }

  /** Create-only file write (used for photos). */
  async createFile(path: string, base64: string, message: string): Promise<void> {
    const res = await this.req(`/contents/${path}`, { method: "PUT", body: JSON.stringify({ message, content: base64 }) });
    if (res.status === 404) throw new GitHubError(404, "Data repo not found. Check Settings.");
  }

  async createIssue(title: string, body: string, labels: string[]): Promise<Issue> {
    const res = await this.req(`/issues`, { method: "POST", body: JSON.stringify({ title, body, labels }) });
    if (res.status === 404) throw new GitHubError(404, "Data repo not found. Check Settings.");
    return (await res.json()) as Issue;
  }

  async listIssues(label: string, perPage = 20): Promise<Issue[]> {
    const res = await this.req(`/issues?labels=${encodeURIComponent(label)}&state=all&sort=created&direction=desc&per_page=${perPage}`);
    if (res.status === 404) return [];
    return (await res.json()) as Issue[];
  }

  async comments(issue: number): Promise<Comment[]> {
    const res = await this.req(`/issues/${issue}/comments?per_page=50`);
    if (res.status === 404) return [];
    return (await res.json()) as Comment[];
  }

  /** Checks the token can read the repo; returns the repo's full name. */
  async ping(): Promise<string> {
    const res = await this.req("");
    if (res.status === 404) throw new GitHubError(404, `Can't see ${this.s.owner}/${this.s.repo}. Check the name, and that the token includes it.`);
    return ((await res.json()) as { full_name: string }).full_name;
  }
}
