import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { canvasPlugin } from "./scripts/canvas-plugin";
import { schemaCanvas } from "./scripts/vite-schema-plugin";

export default defineConfig({
  // Dev-only plugins (apply: "serve"); both must run before cloudflare() so their middleware answers first
  // (/schema; /canvas, fixture frames and /__canvas/tokens).
  plugins: [schemaCanvas(), canvasPlugin(), react(), tailwindcss(), cloudflare()],
});
