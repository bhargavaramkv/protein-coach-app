# protein-coach-app

Static web app (Vite + TypeScript, no framework) for the owner's private data repo
`bhargavaramkv/protein-coach`. GitHub Pages deploys `main` (`.github/workflows/deploy.yml`).

- This repo is public. Never commit personal data, tokens, or files from the data repo.
- `src/types.ts` mirrors the data repo's log format; the issue format in `src/message.ts` is read by
  `docs/inbox-routine.md` there. Change both sides together.
- CSP in `index.html`: only `api.github.com` is reachable; no inline styles or scripts.
- `npm run check` before every commit; merge to `main` deploys.
