#!/usr/bin/env bun
/**
 * Validate candidate publications by requesting each official `/feed` (RSS only, no
 * crawling). Keeps feeds that respond with Substack RSS, records the canonical host
 * after redirects and the feed's own title, and drops the rest.
 *
 *   bun seed/validate.ts candidates.json [more.json ...] --out seed/publications.json
 *
 * Also requires a post since ACTIVE_SINCE and that the feed's title or author matches
 * the intended name (see match.ts), so look-alike or dormant feeds are dropped.
 *
 * Polite by design: concurrency 4, 10s timeout, a clear User-Agent.
 */
import { ACTIVE_SINCE, nameMatches } from "./match";
import { readJson } from "./wrangler";

type Candidate = { url: string; name: string; category: string; author?: string; discovered?: boolean };

const UA = "StxcksBoilerplate/0.1 (+https://github.com/dhruv575/boilerplate)";
const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const out = outIdx >= 0 ? args.splice(outIdx, 2)[1] : "seed/publications.json";
const CONCURRENCY = 4;

const existing: Candidate[] = (await Bun.file(out).exists()) ? await readJson<Candidate[]>(out) : [];
const known = new Set(existing.map((p) => p.url));
const candidates = (await Promise.all(args.map((f) => readJson<Candidate[]>(f)))).flat();
const seen = new Set<string>();
const todo = candidates.filter((c) => {
  const k = c.url.toLowerCase().replace(/\/+$/, "");
  if (seen.has(k) || known.has(k)) return false;
  seen.add(k);
  return true;
});
console.log(`${todo.length} candidates to check (${existing.length} already validated)`);

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();

async function check(c: Candidate): Promise<Candidate> {
  const base = c.url.replace(/\/+$/, "");
  const res = await fetch(`${base}/feed`, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(String(res.status));
  const xml = await res.text();
  if (!/<rss[\s>]/i.test(xml) || !/substack/i.test(xml.slice(0, 4000))) throw new Error("not substack rss");
  const items = (xml.match(/<item[\s>]/gi) ?? []).length;
  if (!items) throw new Error("empty feed");
  const head = xml.split(/<item[\s>]/i)[0];
  const title = decode(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "") || c.name;
  const dates = [...xml.matchAll(/<pubDate>([^<]+)<\/pubDate>/gi)].map((m) => Date.parse(m[1])).filter(Number.isFinite);
  if (!dates.length || Math.max(...dates) < ACTIVE_SINCE) throw new Error("inactive");
  const author = decode(xml.match(/<dc:creator>([\s\S]*?)<\/dc:creator>/i)?.[1] ?? "");
  if (!c.discovered && !nameMatches(c.name, title, author) && !(c.author && nameMatches(c.author, title, author))) throw new Error("name mismatch");
  const url = `https://${new URL(res.url).hostname.toLowerCase()}`;
  return { url, name: title.replace(/\s+/g, " "), category: c.category };
}

const kept = [...existing];
const keptUrls = new Set(kept.map((p) => p.url));
let ok = 0,
  bad = 0;
const queue = [...todo];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      try {
        const p = await check(c);
        if (keptUrls.has(p.url)) continue;
        keptUrls.add(p.url);
        kept.push(p);
        ok++;
      } catch {
        bad++;
      }
      if ((ok + bad) % 50 === 0) console.log(`  checked ${ok + bad}/${todo.length}: ${ok} ok, ${bad} dropped`);
    }
  }),
);
kept.sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
await Bun.write(out, `${JSON.stringify(kept, null, 1)}\n`);
console.log(`done: +${ok} valid, ${bad} dropped, ${kept.length} total -> ${out}`);
