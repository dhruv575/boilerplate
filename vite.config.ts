import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { schemaCanvas } from "./scripts/vite-schema-plugin";

export default defineConfig({
  // schemaCanvas() is dev-only (apply: "serve") and must come before cloudflare() to answer /schema first.
  plugins: [schemaCanvas(), react(), tailwindcss(), cloudflare()],
});
