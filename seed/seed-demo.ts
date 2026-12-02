#!/usr/bin/env bun
/**
 * bun run seed:demo — demo people, posts, ratings, follows and collections in the LOCAL D1
 * database (never remote), then the trending scores the cron would compute.
 *
 * Sign in with demo@example.com / starter-demo
 */
import { demoSql } from "./demo-data";
import { wrangler } from "./wrangler";

wrangler(["d1", "migrations", "apply", "DB", "--local"]);

const file = "seed/.generated/demo.sql";
await Bun.write(file, demoSql()); // creates the directory
wrangler(["d1", "execute", "DB", "--local", "--file", file, "--yes"]);
// Same scoring as src/server/cron.ts (recomputeTrending), so Discover's trending rail is real.
const now = Date.now();
wrangler([
  "d1",
  "execute",
  "DB",
  "--local",
  "--command",
  `UPDATE post SET trending = t.score FROM (SELECT post_id, sum((stars - 2.5) * pow(0.5, (${now} - created_at) * 1.0 / 86400000)) + 0.001 * count(*) AS score FROM rating WHERE created_at >= ${now - 7 * 86400000} GROUP BY post_id) t WHERE t.post_id = post.id AND t.score > 0`,
]);
console.log("\nDemo data loaded. Sign in with demo@example.com / starter-demo");
