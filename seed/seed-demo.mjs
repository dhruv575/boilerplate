#!/usr/bin/env node
/**
 * npm run seed:demo — demo state in the LOCAL D1 database (never remote).
 *
 * - If the real catalog is loaded (`npm run seed`), keep it, and add demo readers who
 *   follow well-known real publications and rate their recent posts.
 * - Otherwise load the small offline fixture (10 fictional publications, 60 articles).
 *
 * Either way: sign in with demo@stacks.local / stacks-demo
 * Force the fixture with: npm run seed:demo -- --fixture
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { demoSql, REAL_POPULAR, realDemoSql } from "./demo-data.mjs";

const win = process.platform === "win32";
const wrangler = (args) => execFileSync("npx", ["wrangler", ...args], { stdio: ["ignore", "ignore", "inherit"], shell: win });
const query = (sql) => {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command", win ? `"${sql}"` : sql], {
    encoding: "utf8",
    shell: win,
    stdio: ["ignore", "pipe", "ignore"],
  });
  return JSON.parse(out)[0].results;
};

wrangler(["d1", "migrations", "apply", "DB", "--local"]);

const [{ n: realPubs }] = query(`SELECT count(*) AS n FROM publication WHERE url NOT LIKE '%.example.com'`);
const useReal = realPubs >= 50 && !process.argv.includes("--fixture");

let sql;
if (useReal) {
  const slugs = REAL_POPULAR.map((s) => `'${s}'`).join(",");
  const since = Date.now() - 21 * 24 * 3600 * 1000;
  const recent = query(
    `SELECT a.id, p.slug FROM article a JOIN publication p ON p.id = a.publication_id WHERE p.slug IN (${slugs}) AND a.cover_url IS NOT NULL AND a.published_at >= ${since} ORDER BY a.published_at DESC LIMIT 200`,
  );
  sql = realDemoSql(recent);
  console.log(`Real catalog found (${realPubs} publications). Demo readers will rate ${Math.min(recent.length, REAL_POPULAR.length * 2)} recent real posts.`);
} else {
  sql = demoSql();
  console.log("No real catalog loaded; using the offline fixture. Run `npm run seed` first for real data.");
}

mkdirSync("seed/.generated", { recursive: true });
const file = "seed/.generated/demo.sql";
writeFileSync(file, sql);
wrangler(["d1", "execute", "DB", "--local", "--file", file, "--yes"]);
console.log("\nDemo data loaded. Sign in with demo@stacks.local / stacks-demo");
