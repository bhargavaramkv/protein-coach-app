import { defineConfig } from "vite";

// GitHub Pages serves the site from /protein-coach-app/.
export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  build: { outDir: "dist", sourcemap: false },
});
