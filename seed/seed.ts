#!/usr/bin/env bun
/**
 * bun run seed — fetch every publication in seed/publications.json through its
 * official RSS `/feed` and load the metadata into the LOCAL D1 database.
 *
 *   bun run seed                 # all publications
 *   bun run seed -- --limit 50   # first 50 (quick try)
 *
 * Polite by design: at most 4 requests in flight, a 10s timeout, a clear User-Agent,
 * failures are skipped. Only metadata is stored (title, subtitle, link, date, a
 * <=300 char excerpt, cover URL, author); bodies are discarded.
 */
import { fetchFeed, slugFromUrl } from "../src/server/feeds.ts";
import { query, readJson, wrangler } from "./wrangler";

const CONCURRENCY = 4;
const args = process.argv.slice(2);
const limitArg = args.indexOf("--limit");
const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;

const all = (await readJson<{ url: string; name: string; category: string }[]>("seed/publications.json")).slice(0, limit);
console.log(`Fetching ${all.length} feeds (concurrency ${CONCURRENCY})…`);

const q = (v: unknown) => (v == null ? "NULL" : typeof v === "number" ? String(Math.round(v)) : `'${String(v).replace(/'/g, "''")}'`);
const slugs = new Set<string>();
const sql: string[] = [];
let ok = 0;
let failed = 0;
let articles = 0;
let done = 0;
const now = Date.now();

const queue = [...all];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let pub = queue.shift(); pub; pub = queue.shift()) {
      try {
        const feed = await fetchFeed(pub.url, 10_000);
        let slug = slugFromUrl(pub.url);
        while (slugs.has(slug)) slug = `${slug}-x`;
        slugs.add(slug);
        sql.push(
          `INSERT INTO publication (slug, name, author, description, url, category, image, last_polled_at) VALUES (${
            // An existing row for a different URL may already own this slug; suffix ours.
            `CASE WHEN EXISTS (SELECT 1 FROM publication WHERE slug = ${q(slug)} AND url != ${q(pub.url)}) THEN ${q(slug)} || '-' || lower(hex(randomblob(2))) ELSE ${q(slug)} END`
          }, ${[pub.name || feed.title || slug, feed.author, feed.description?.slice(0, 500), pub.url, pub.category, feed.image, now]
            .map(q)
            .join(
              ", ",
            )}) ON CONFLICT (url) DO UPDATE SET name = excluded.name, category = excluded.category, image = coalesce(excluded.image, publication.image), description = coalesce(excluded.description, publication.description), last_polled_at = excluded.last_polled_at;`,
        );
        for (const i of feed.items) {
          sql.push(
            `INSERT INTO article (publication_id, guid, title, subtitle, url, author, published_at, excerpt, cover_url) VALUES ((SELECT id FROM publication WHERE url = ${q(pub.url)}), ${[
              i.guid,
              i.title,
              i.subtitle,
              i.url,
              i.author,
              i.publishedAt,
              i.excerpt,
              i.coverUrl,
            ]
              .map(q)
              .join(", ")}) ON CONFLICT (guid) DO NOTHING;`,
          );
        }
        ok++;
        articles += feed.items.length;
      } catch (err) {
        failed++;
        if (process.env.VERBOSE) console.warn(`  skip ${pub.url}: ${(err as Error).message}`);
      }
      if (++done % 50 === 0) console.log(`  ${done}/${all.length} (${ok} ok, ${failed} skipped, ${articles} articles)`);
    }
  }),
);

const file = "seed/.generated/seed.sql";
await Bun.write(file, `${sql.join("\n")}\n`); // creates seed/.generated
console.log(`Fetched ${ok} feeds (${failed} skipped), ${articles} articles. Writing to local D1…`);

wrangler(["d1", "migrations", "apply", "DB", "--local"]);
wrangler(["d1", "execute", "DB", "--local", "--file", file, "--yes"]);
const [counts] = query<{ pubs: number; articles: number }>("SELECT (SELECT count(*) FROM publication) AS pubs, (SELECT count(*) FROM article) AS articles");
console.log(`Local D1 now has ${counts.pubs} publications and ${counts.articles} articles.`);
