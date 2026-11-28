#!/usr/bin/env node
/**
 * Prune seed/publications.json using what the last `npm run seed` stored in local D1:
 *  - inactive: newest post older than ACTIVE_SINCE (or no posts)
 *  - mis-identified: feed title/author doesn't match the name we intended
 *    (intended names come from candidate files passed with --candidates)
 *
 *   node seed/prune.mjs --candidates path/to/cand-*.json [--dry]
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { ACTIVE_SINCE, nameMatches } from "./match.mjs";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const ci = args.indexOf("--candidates");
const candFiles = ci >= 0 ? args.slice(ci + 1).filter((a) => !a.startsWith("--")) : [];

const host = (u) => new URL(u).hostname.replace(/^www\./, "").toLowerCase();
const intended = new Map();
for (const f of candFiles) for (const c of JSON.parse(readFileSync(f, "utf8"))) intended.set(host(c.url), c.name);

const win = process.platform === "win32";
const sql = `SELECT p.url, p.name, p.author, max(a.published_at) AS last, count(a.id) AS n FROM publication p LEFT JOIN article a ON a.publication_id = p.id GROUP BY p.id`;
const out = execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command", win ? `"${sql}"` : sql], {
  encoding: "utf8",
  shell: win,
  stdio: ["ignore", "pipe", "ignore"],
});
const stats = new Map(JSON.parse(out)[0].results.map((r) => [r.url, r]));

const pubs = JSON.parse(readFileSync("seed/publications.json", "utf8"));
const keep = [];
const dropped = { inactive: [], mismatch: [], unseeded: [] };
for (const p of pubs) {
  const s = stats.get(p.url);
  if (!s) {
    dropped.unseeded.push(p.url);
    continue;
  }
  if (!s.last || s.last < ACTIVE_SINCE) {
    dropped.inactive.push(`${p.url} (${s.last ? new Date(s.last).toISOString().slice(0, 10) : "no posts"})`);
    continue;
  }
  const want = intended.get(host(p.url));
  if (want && !nameMatches(want, s.name, s.author)) {
    dropped.mismatch.push(`${p.url}: wanted "${want}", feed "${s.name}" by ${s.author ?? "?"}`);
    continue;
  }
  keep.push(p);
}
console.log(`keep ${keep.length}; inactive ${dropped.inactive.length}; mismatch ${dropped.mismatch.length}; unseeded ${dropped.unseeded.length}`);
if (args.includes("--verbose")) console.log(JSON.stringify(dropped, null, 1));
if (!dry) writeFileSync("seed/publications.json", JSON.stringify(keep, null, 1) + "\n");
