import { defineConfig } from "vite";

// GitHub Pages serves the site from /protein-coach-app/.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  // No data: URIs: the CSP only allows same-origin fonts and scripts.
  build: { outDir: "dist", sourcemap: false, assetsInlineLimit: 0 },
});
