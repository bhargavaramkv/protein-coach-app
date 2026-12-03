import { GitHub, saveSettings, type Settings } from "../github";
import { emit, setSettings, store, type Theme } from "../store";
import { ago, banner, button, segmented, toast } from "../ui/components";
import { h } from "../ui/dom";
import { icon, mark } from "../ui/icons";

const THEME_KEY = "protein-coach.theme";
export function loadTheme(): Theme {
  try { const t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : "system"; } catch { return "system"; }
}
export function applyTheme(t: Theme) {
  if (t === "system") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem(THEME_KEY, t); } catch { /* per-tab only */ }
}

const ROUTINE_PROMPT = "Follow docs/inbox-routine.md in this repository exactly.";
let status: { tone: "ok" | "danger" | "info"; text: string } | null = null;
let confirmForget = false;
let reveal = false;
let draft: Settings | null = null; // what's typed, kept across re-renders until saved

export function view(): Node {
  const s = store.settings;
  const d = (draft ??= { ...s });
  const input = (id: keyof Settings, extra: Record<string, unknown>) => {
    const el = h("input", { id, class: "input", autocomplete: "off", spellcheck: "false", ...extra }) as HTMLInputElement;
    el.value = d[id];
    el.addEventListener("input", () => { d[id] = el.value; });
    return el;
  };
  const tok = input("token", { type: reveal ? "text" : "password", class: "input mono", placeholder: "github_pat_…" });
  const owner = input("owner", {});
  const repo = input("repo", {});

  const save = async (e: Event) => {
    e.preventDefault();
    const next: Settings = { token: tok.value.trim(), owner: owner.value.trim(), repo: repo.value.trim() };
    if (!next.token) { status = { tone: "danger", text: "Paste a token first." }; emit(); return; }
    status = { tone: "info", text: "Checking access…" }; emit();
    try {
      const name = await new GitHub(next).ping();
      saveSettings(next); setSettings(next); draft = null;
      status = { tone: "ok", text: `Connected to ${name}.` };
      toast("Connected. Your data loads from GitHub now.", { label: "Open Today", href: "#today" });
    } catch (err) { status = { tone: "danger", text: err instanceof Error ? err.message : String(err) }; }
    emit();
  };

  const connected = !!s.token;
  return h("div", { class: "page settings" },
    h("header", { class: "page-head" }, h("div", {}, h("p", { class: "eyebrow" }, "Setup"), h("h1", {}, "Settings"))),
    h("div", { class: "settings-grid" },
      h("section", { class: "panel" },
        h("div", { class: "section-head" }, h("h2", {}, "Connection"),
          h("span", { class: `conn ${connected ? "on" : "off"}` }, h("i", { "aria-hidden": "true" }), connected ? `${s.owner}/${s.repo}${store.lastSync ? ` · synced ${ago(store.lastSync)}` : ""}` : "Not connected")),
        h("form", { class: "form", onsubmit: save },
          h("div", { class: "field" },
            h("label", { for: "token" }, "GitHub token"),
            h("div", { class: "input-row" }, tok,
              h("button", { type: "button", class: "icon-btn", "aria-label": reveal ? "Hide token" : "Show token", onclick: () => { reveal = !reveal; emit(); } }, icon(reveal ? "eyeOff" : "eye", 18))),
            h("p", { class: "hint" }, "Stored only in this browser. Sent only to api.github.com.")),
          h("div", { class: "field-row" },
            h("div", { class: "field" }, h("label", { for: "owner" }, "Owner"), owner),
            h("div", { class: "field" }, h("label", { for: "repo" }, "Data repository"), repo)),
          status ? h("p", { class: `form-status tone-text-${status.tone === "danger" ? "danger" : status.tone === "ok" ? "ok" : "muted"}`, role: "status" }, status.text) : null,
          h("div", { class: "form-actions" },
            button("Save and test", { variant: "primary", type: "submit", icon: "key" }),
            connected && !confirmForget ? button("Forget token", { variant: "ghost", onClick: () => { confirmForget = true; emit(); } }) : null,
            confirmForget ? h("span", { class: "confirm" }, "Remove the token from this device?",
              button("Remove", { variant: "danger", size: "sm", onClick: () => { const next = { ...s, token: "" }; saveSettings(next); setSettings(next); draft = null; confirmForget = false; status = null; emit(); } }),
              button("Cancel", { variant: "ghost", size: "sm", onClick: () => { confirmForget = false; emit(); } })) : null))),

      h("section", { class: "panel" },
        h("div", { class: "section-head" }, h("h2", {}, "Appearance")),
        h("div", { class: "pref" }, h("div", {}, h("p", { class: "pref-title" }, "Theme"), h("p", { class: "hint" }, "System follows your device.")),
          segmented("Theme", [{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] as { value: Theme; label: string }[], loadTheme(), (t) => { applyTheme(t); emit(); }))),

      h("section", { class: "panel span-2" },
        h("div", { class: "section-head" }, h("h2", {}, "One-time setup")),
        h("ol", { class: "steps" },
          step(1, "Create a token", ["GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.", "Repository access: only ", h("code", {}, "protein-coach"), ". Permissions: Contents and Issues, read and write.", " Pick an expiry and paste it above."],
            h("a", { class: "btn btn-ghost btn-sm", href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noopener noreferrer" }, icon("external", 14), h("span", {}, "Open GitHub"))),
          step(2, "Let Claude answer", ["At claude.ai/code/routines create a task on ", h("code", {}, "bhargavaramkv/protein-coach"), " with the prompt below, triggered by GitHub event → Issue → opened."],
            h("div", { class: "copy-row" }, h("code", { class: "copy-text" }, ROUTINE_PROMPT),
              button("Copy", { variant: "ghost", size: "sm", icon: "copy", onClick: async () => { try { await navigator.clipboard.writeText(ROUTINE_PROMPT); toast("Prompt copied"); } catch { toast("Select the text to copy it"); } } }))),
          step(3, "Install on your phone", ["iPhone: Share → Add to Home Screen. Android: menu → Install app. It opens full screen like an app."], null))),

      h("section", { class: "panel span-2 muted-panel" },
        h("div", { class: "how" }, mark(20),
          h("p", {}, "Each message becomes an issue in your private repo. A Claude Code scheduled task logs it and replies there, on your Claude subscription with no API key. This site holds no data of its own.")))));
}

function step(n: number, title: string, body: (string | Node)[], action: Node | null) {
  return h("li", { class: "step" }, h("span", { class: "step-n num", "aria-hidden": "true" }, String(n)),
    h("div", { class: "step-body" }, h("p", { class: "step-title" }, title), h("p", { class: "hint" }, ...body), action));
}

export function welcome(): Node {
  return h("div", { class: "welcome" },
    h("div", { class: "welcome-card" },
      mark(40),
      h("h1", {}, "Protein, handled."),
      h("p", { class: "lede" }, "Tell your coach what you ate in plain words or a photo. Claude works out the protein and macros, logs them, and tells you what's left for the day."),
      h("ul", { class: "welcome-points" },
        h("li", {}, icon("coach", 18), h("span", {}, h("strong", {}, "Log by talking. "), "“3 roti, dal, curd” is enough.")),
        h("li", {}, icon("today", 18), h("span", {}, h("strong", {}, "See your day. "), "Protein against your target, meal by meal.")),
        h("li", {}, icon("trends", 18), h("span", {}, h("strong", {}, "Watch the trend. "), "Consistency and weight against your plan."))),
      h("a", { class: "btn btn-primary btn-md", href: "#settings" }, h("span", {}, "Connect your data"), icon("chevronRight", 16)),
      h("p", { class: "hint" }, "Your data stays in your private GitHub repository.")),
    store.error ? banner("danger", store.error) : null);
}
