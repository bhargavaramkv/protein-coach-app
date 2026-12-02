# Protein Coach app

Phone-first web app for [Protein Coach](https://github.com/bhargavaramkv/protein-coach) (private data repo).
Live: https://bhargavaramkv.github.io/protein-coach-app/

- **Today:** protein ring, calories and macros against your targets, every meal with its items and assumptions.
- **Coach:** type what you ate or attach photos. The message becomes an issue in the data repo, a Claude
  Code scheduled task logs it and replies, and the reply appears here.
- **Trends:** 28 days of protein and calories, and your weight against the goal.

This repo holds code only. All data stays in the private repo; the browser reads it with your own
fine-grained GitHub token (Contents + Issues, read/write, data repo only), stored on your device.

`npm ci`, `npm run dev`, `npm run check` (typecheck, tests, build). Pushing to `main` deploys to GitHub Pages.
