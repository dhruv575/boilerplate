#!/usr/bin/env bun
/**
 * bun run seed:remote: load the full catalog (publications + recent articles) into the
 * DEPLOYED database in one go, instead of waiting for the self-seeding warm-up and the cron.
 *
 *   1. fetches every feed into the LOCAL database (bun run seed) unless it already has the catalog
 *   2. exports the publication + article tables
 *   3. replaces them in the remote database (refuses if readers have rated anything there)
 *
 * Optional: a fresh deploy fills itself over time without this.
 */
import { mkdirSync } from "node:fs";

import { query, wrangler } from "../seed/wrangler";

const WRANGLER = [process.execPath, "node_modules/wrangler/bin/wrangler.js"];
const remote = <T>(sql: string): T[] => {
  const r = Bun.spawnSync([...WRANGLER, "d1", "execute", "DB", "--remote", "--json", "--command", sql], { stdout: "pipe", stderr: "inherit" });
  if (!r.success) throw new Error(`remote query failed: ${sql}`);
  return JSON.parse(r.stdout.toString())[0].results as T[];
};

const [{ n: localPubs }] = query<{ n: number }>("SELECT count(*) AS n FROM publication");
if (localPubs < 500) {
  console.log("Local database has no full catalog yet: running bun run seed (a few minutes)…");
  const s = Bun.spawnSync([process.execPath, "seed/seed.ts"], { stdout: "inherit", stderr: "inherit" });
  if (!s.success) process.exit(1);
}

const [{ n: ratings }] = remote<{ n: number }>("SELECT count(*) AS n FROM rating");
if (ratings > 0 && !process.argv.includes("--force")) {
  console.error(`The deployed database already has ${ratings} ratings; replacing the catalog would delete them. Aborting (pass --force to do it anyway).`);
  process.exit(1);
}

mkdirSync("seed/.generated", { recursive: true });
const out = "seed/.generated/content.sql";
wrangler(["d1", "export", "DB", "--local", "--no-schema", "--table", "publication", "--table", "article", "--output", out]);
const sql = `DELETE FROM article;\nDELETE FROM publication;\n${await Bun.file(out).text()}`;
await Bun.write(out, sql);

console.log("Importing into the remote database…");
const r = Bun.spawnSync([...WRANGLER, "d1", "execute", "DB", "--remote", "--yes", "--file", out], { stdout: "inherit", stderr: "inherit" });
if (!r.success) process.exit(1);
const [c] = remote<{ p: number; a: number }>("SELECT (SELECT count(*) FROM publication) AS p, (SELECT count(*) FROM article) AS a");
console.log(`Remote catalog: ${c.p} publications, ${c.a} articles.`);
