import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

import { canvasPlugin } from "./scripts/canvas-plugin";
import { schemaCanvas } from "./scripts/vite-schema-plugin";

export default defineConfig({
  // Dev-only plugins (apply: "serve") run first so their middleware answers /__schema/* and
  // /__canvas/tokens. The Worker (src/server/index.ts) is React Router's SSR environment.
  // Scan every client module up front so dev never re-optimizes deps mid-session (a re-optimize
  // reloads the page and breaks in-flight dynamic imports, e.g. on a cold canvas run).
  optimizeDeps: { entries: ["src/client/**/*.tsx"] },
  plugins: [schemaCanvas(), canvasPlugin(), cloudflare({ viteEnvironment: { name: "ssr" } }), tailwindcss(), reactRouter()],
});
