#!/usr/bin/env bun
/**
 * Prune seed/publications.json using what the last `bun run seed` stored in local D1:
 *  - inactive: newest post older than ACTIVE_SINCE (or no posts)
 *  - mis-identified: feed title/author doesn't match the name we intended
 *    (intended names come from candidate files passed with --candidates)
 *
 *   bun seed/prune.ts --candidates path/to/cand-*.json [--dry]
 */
import { ACTIVE_SINCE, nameMatches } from "./match";
import { query, readJson } from "./wrangler";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const ci = args.indexOf("--candidates");
const candFiles = ci >= 0 ? args.slice(ci + 1).filter((a) => !a.startsWith("--")) : [];

const host = (u: string) => new URL(u).hostname.replace(/^www\./, "").toLowerCase();
const intended = new Map<string, string>();
for (const f of candFiles) for (const c of await readJson<{ url: string; name: string }[]>(f)) intended.set(host(c.url), c.name);

const sql = `SELECT p.url, p.name, p.author, max(a.published_at) AS last, count(a.id) AS n FROM publication p LEFT JOIN article a ON a.publication_id = p.id GROUP BY p.id`;
type Stat = { url: string; name: string; author: string | null; last: number | null; n: number };
const stats = new Map(query<Stat>(sql).map((r) => [r.url, r]));

const pubs = await readJson<{ url: string; name: string; category: string }[]>("seed/publications.json");
const keep: typeof pubs = [];
const dropped = { inactive: [] as string[], mismatch: [] as string[], unseeded: [] as string[] };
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
if (!dry) await Bun.write("seed/publications.json", `${JSON.stringify(keep, null, 1)}\n`);
