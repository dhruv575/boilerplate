#!/usr/bin/env bun
/**
 * Find more publications from the feeds we already follow: writers link to each other,
 * so the official RSS of publications in seed/publications.json mentions other
 * `*.substack.com` publications. This only ever requests `/feed` URLs; it never touches
 * substack.com pages, leaderboards or internal APIs.
 *
 *   bun seed/discover.ts --out candidates.json [--sample 400] [--min 2]
 *
 * Output candidates carry `discovered: true` (no intended name to check); run them
 * through seed/validate.ts, which still requires Substack RSS and recent activity.
 */
import { readJson } from "./wrangler";

const UA = "StxcksBoilerplate/0.1 (+https://github.com/dhruv575/boilerplate)";
const args = process.argv.slice(2);
const opt = (k: string, d: string | number) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const out = String(opt("--out", "seed/.generated/discovered.json"));
const sample = Number(opt("--sample", 400));
const min = Number(opt("--min", 2));

const pubs = await readJson<{ url: string; category: string }[]>("seed/publications.json");
const known = new Set(pubs.map((p) => new URL(p.url).hostname.replace(/^www\./, "")));
const IGNORE = new Set(["www", "open", "on", "cdn", "support", "read", "email", "api", "help", "blog"]);

const counts = new Map<string, { n: number; cats: Map<string, number> }>();
const queue = pubs.slice(0, sample);
let done = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      try {
        const res = await fetch(`${p.url}/feed`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(10_000) });
        const xml = await res.text();
        const hosts = new Set([...xml.matchAll(/https?:\/\/([a-z0-9-]{3,40})\.substack\.com/gi)].map((m) => m[1].toLowerCase()));
        for (const sub of hosts) {
          const host = `${sub}.substack.com`;
          if (IGNORE.has(sub) || known.has(host)) continue;
          const e = counts.get(host) ?? { n: 0, cats: new Map() };
          e.n++;
          e.cats.set(p.category, (e.cats.get(p.category) ?? 0) + 1);
          counts.set(host, e);
        }
      } catch {
        /* skip */
      }
      if (++done % 100 === 0) console.log(`  scanned ${done}/${Math.min(sample, pubs.length)}, ${counts.size} hosts`);
    }
  }),
);

const candidates = [...counts]
  .filter(([, e]) => e.n >= min)
  .sort((a, b) => b[1].n - a[1].n)
  .map(([host, e]) => ({
    url: `https://${host}`,
    name: host.split(".")[0],
    category: [...e.cats].sort((a, b) => b[1] - a[1])[0][0],
    discovered: true,
    mentions: e.n,
  }));
await Bun.write(out, JSON.stringify(candidates, null, 1));
console.log(`${candidates.length} candidates mentioned by >= ${min} feeds -> ${out}`);
