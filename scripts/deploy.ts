#!/usr/bin/env bun
/**
 * bun run deploy (after `bun run build`): applies D1 migrations to the remote database, then
 * deploys. Needs only `bunx wrangler login` once. Wrangler creates the D1 database and R2
 * bucket named in wrangler.jsonc on the first deploy, or reuses them by name.
 *
 * On the very first deploy the database may not exist yet (wrangler creates it during
 * `wrangler deploy`). Then the order flips: deploy, then migrate. The app tolerates the few
 * seconds without tables (src/server/bootstrap.ts retries on the next request).
 */
const WRANGLER = [process.execPath, "node_modules/wrangler/bin/wrangler.js"];

function run(args: string[], quietFail = false) {
  const r = Bun.spawnSync([...WRANGLER, ...args], { stdout: "inherit", stderr: quietFail ? "pipe" : "inherit", env: { ...process.env, CI: "1" } });
  return { ok: r.success, err: r.stderr?.toString() ?? "" };
}

const migrate = ["d1", "migrations", "apply", "DB", "--remote"];
const first = run(migrate, true);
if (first.ok) {
  if (!run(["deploy"]).ok) process.exit(1);
} else if (/not found|couldn't find|does not exist|no database/i.test(first.err)) {
  console.log("Database not created yet: deploying first (wrangler creates it), then migrating.");
  if (!run(["deploy"]).ok) process.exit(1);
  if (!run(migrate).ok) process.exit(1);
} else {
  process.stderr.write(first.err);
  process.exit(1);
}
