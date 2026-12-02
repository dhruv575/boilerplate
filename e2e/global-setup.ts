/**
 * Before and after every E2E run: delete the accounts the suite signs up (e2e-*@example.com,
 * see helpers.ts signUpFresh) from the LOCAL D1. Their posts, likes, comments and follows
 * cascade. Without this they pile up between runs and skew the demo data that
 * `bun run check:queries` budgets are measured on, so `bun run verify` can run repeatedly.
 */
import { spawnSync } from "node:child_process";

export function cleanE2eAccounts() {
  const r = spawnSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB", "--local", "--command", `DELETE FROM "user" WHERE email LIKE 'e2e-%@example.com'`],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  if (r.status !== 0) console.warn("e2e cleanup: could not delete E2E accounts from the local D1");
}

export default function globalSetup() {
  cleanE2eAccounts();
  return () => cleanE2eAccounts(); // teardown
}
