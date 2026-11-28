#!/usr/bin/env bun
/**
 * bun run setup: one command from a fresh clone to a working local app.
 *   1. writes .dev.vars (local-only settings) if it doesn't exist
 *   2. applies the D1 migrations to the local database
 *   3. loads demo data (bun run seed:demo)
 * Then: bun run dev
 */
import { existsSync } from "node:fs";

import { wrangler } from "./wrangler";

if (!existsSync(".dev.vars")) {
  await Bun.write(
    ".dev.vars",
    `# Local-only settings. Never commit this file; production needs none of these.
# Enables POST /api/dev/* helpers (seeding). Never set in production.
DEV_MODE=1
# Local data comes from \`bun run seed:demo\` / \`bun run seed\`, so the self-seeding
# used by fresh deploys stays off here.
AUTO_SEED=0
# Optional GitHub sign-in: https://github.com/settings/developers
# callback http://localhost:5173/api/auth/callback/github
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
`,
  );
  console.log("Wrote .dev.vars");
}

wrangler(["d1", "migrations", "apply", "DB", "--local"]);
const demo = Bun.spawnSync([process.execPath, "seed/seed-demo.ts", ...process.argv.slice(2)], { stdout: "inherit", stderr: "inherit" });
if (demo.exitCode !== 0) process.exit(demo.exitCode ?? 1);
console.log("\nReady. Run: bun run dev  (http://localhost:5173, demo login demo@stxcks.local / stxcks-demo)");
