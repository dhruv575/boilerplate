---

name: optimizing-queries
description: Optimizing queries — rules for every D1 (SQLite) read and write in Stxcks: bounded reads, indexes and EXPLAIN QUERY PLAN, no per-row subqueries on hot paths, denormalized counters, keyset pagination, batching, parallel reads, FTS5, caching, and the Free plan's rows-read budget. Use when adding or changing any SQL, an API route that reads data, a list/feed/count, a cron job, or when an endpoint is slow or D1 usage is high.
---

# Optimizing queries

D1 bills **rows read** (Free plan: 5 million a day, 100k writes). Rows read counts every row SQLite touches, including index entries and rows a `WHERE` later discards, not rows returned. A page that touches 150k rows exhausts the Free plan after ~35 views a day. Latency follows the same curve. So the budget is per endpoint, measured, and written down.

Ported from Cosign's data-access and hot-path audits (Convex) and translated to D1 + Hono + TanStack Query. Measure with `bun scripts/measure-queries.ts` (rows read, statements and ms per endpoint; `--detail <name> --explain` for per-statement plans). Results live in `docs/audit/queries.md`.

## Rules

### Budget and measurement

- **Q1 Every endpoint has a rows-read budget.** Interactive reads: < 5k rows (Discover is the heaviest at ~3.5k signed out). Detail pages: < 500. Anything over budget needs a reason in `docs/audit/queries.md`.
- **Q2 Measure, don't guess.** Run `bun scripts/measure-queries.ts` on the seeded catalog (`bun run seed` + `bun run seed:demo`) before and after a change; record both. Statement count and rows read are separate numbers: report both, plus latency.
- **Q3 Read the plan.** `EXPLAIN QUERY PLAN` for every new query: `SEARCH … USING INDEX` good; `SCAN table` on a big table, `USE TEMP B-TREE FOR ORDER BY` over many rows, or `CORRELATED SCALAR SUBQUERY` per row are findings.

### Shape of reads

- **Q4 Bounded.** Every list has a `LIMIT`; an index does not bound a result. No "load everything then slice in JS".
- **Q5 No per-row subqueries on lists.** `(SELECT count(*) FROM rating WHERE …)` per row × hundreds of rows was 90% of Discover. Use a denormalized column (Q8) or one grouped query joined in.
- **Q6 Filter and sort on indexed columns of the table you're walking.** `WHERE p.category = ? ORDER BY a.published_at` walks every article by date and checks the joined publication; a copy of `category` on `article` + index `(category, published_at DESC)` reads 10 rows. Prefer composite indexes in filter-then-order shape; drop an index that is a prefix of another unless you need its order.
- **Q7 Select the columns you need.** No `SELECT *` on wide rows in lists (SQLite reads the row anyway, but the response and JSON cost don't). One shared card shape (`ARTICLE_SELECT`) for every article list.

### Counts and counters

- **Q8 Denormalize hot counts; keep them exact with triggers.** `article.rating_count/rating_sum`, `publication.article_count/rating_count/follower_count/last_published_at`, global `counter` rows (`migrations/0005_counters.sql`). Denormalize only when the path is hot and many readers pay the join. The live tables stay the truth: a test (`test/counters.test.ts`) compares counters to live counts after every kind of write.
- **Q9 Never `COUNT(*)` a whole growing table on a request path.** It reads every row. Use a `counter` row, or count a small indexed scope (`WHERE user_id = ?`).
- **Q10 Partial indexes for "has any" filters** (`article_rated_idx … WHERE rating_count > 0` for the sitemap).

### Pagination

- **Q11 Keyset over OFFSET.** `WHERE (published_at, id) < (?, ?) ORDER BY published_at DESC, id DESC LIMIT n`; OFFSET reads and throws away every skipped row. OFFSET is acceptable only over a small, partial-indexed set (sitemap pages).
- **Q12 Small pages on phones**; the cursor belongs to its scope and query.

### Round trips

- **Q13 Independent reads run in parallel** (`Promise.all`) once auth is known; dependent reads stay sequential. Cap fan-out (≤ 8 concurrent) for loops over user input.
- **Q14 Batch writes** with `db.batch([...])` (one round trip, one transaction); bulk inserts as multi-row `INSERT … VALUES (…),(…)` chunks under D1's 100 KB statement / 100 bound-parameter limits; use `json_each(?)` to pass a list as one parameter (compound `UNION ALL` hits SQLite's term limit).
- **Q15 No N+1.** A loop that awaits a query per item is a finding; fetch the set with `IN (…)`/`json_each` or a join.

### Auth and per-request overhead

- **Q16 Build expensive clients once per isolate.** Better Auth built per request re-introspected the schema (~25 statements) on every API call; it's memoized (`createAuth`). Session reads come from Better Auth's signed `cookieCache` (5 min), and requests without a session cookie skip the lookup entirely.

### Search

- **Q17 FTS5 for text.** `MATCH` with prefix terms, `bm25()` weights, `LIMIT` inside the FTS subquery, then join cards. `LIKE '%x%'` scans the table: fine only for small tables (publications, ~1k rows); say so.

### Caching and the client

- **Q18 The client cache is the first cache.** TanStack Query `staleTime` means Back and revisits cost zero reads. Tabs and filters filter cached data rather than refetching (see web-responsiveness › Actions feel instant). Mutations patch caches optimistically and invalidate narrowly.
- **Q19 Immutable or slow-changing outputs are cached at the edge or in R2** (OG cards keyed by a data hash; `Cache-Control` on sitemaps, robots, llms.txt). Every cache has an owner, a key, a lifetime and an invalidation rule; never cache private data in a shared cache.
- **Q20 Don't put `Date.now()` in cache keys**; bucket time (per day) if a response must vary with it.

### Background work

- **Q21 Cron and warm-up work in bounded batches** that fit the Free plan's per-invocation subrequest budget (45 feeds a run), picking work by an indexed column (`publication_polled_idx`), and writing with `batch`.

### Seeing the schema

- **Q22 Look at the schema before and after a change.** `/schema` in `bun run dev` (dev only) draws the real local D1 (tables, FKs, indexes, triggers, FTS5, row counts) and, per table or column, the server queries touching it with their `EXPLAIN QUERY PLAN` (scans flagged) and rows read from the last `bun run check:queries`. Workflow: write the migration, `bun run db:migrate`, check `/schema` (timeline shows what the migration added), then `bun run schema:docs` (`bun run check` fails while `docs/schema.md` is stale).

## Checklist

- [ ] Q1 Endpoint rows-read within budget; numbers in `docs/audit/queries.md`
- [ ] Q2 Before/after measured with `scripts/measure-queries.ts`
- [ ] Q3 `EXPLAIN QUERY PLAN` shows index searches, no big scans or per-row subqueries
- [ ] Q4 Every list bounded by `LIMIT`
- [ ] Q5 No correlated count/avg per row on list queries
- [ ] Q6 Filter + order use one composite index on the walked table
- [ ] Q7 Only needed columns; shared card shape
- [ ] Q8 Hot counts denormalized with triggers + drift test
- [ ] Q9 No whole-table `COUNT(*)` on request paths
- [ ] Q10 Partial index for "has any" filters
- [ ] Q11 Keyset pagination (OFFSET only on small partial sets)
- [ ] Q13 Independent reads parallel; fan-out capped
- [ ] Q14 Writes batched; bulk inserts chunked; lists via `json_each`
- [ ] Q15 No N+1 loops
- [ ] Q16 No per-request client construction or schema introspection
- [ ] Q17 Text search through FTS5
- [ ] Q18 Tabs/filters don't refetch; mutations invalidate narrowly
- [ ] Q19 Cache ownership, key, lifetime and invalidation written down
- [ ] Q21 Cron batches bounded and index-driven
- [ ] Q22 Schema change: migration applied locally, checked on `/schema`, `docs/schema.md` regenerated

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"optimizing-queries"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- `scripts/measure-queries.ts`, `docs/audit/queries.md`, `migrations/0005_counters.sql`, `test/counters.test.ts`
- D1 pricing and limits: https://developers.cloudflare.com/d1/platform/pricing/ · https://developers.cloudflare.com/d1/platform/limits/
- SQLite query planner: https://www.sqlite.org/eqp.html · https://www.sqlite.org/queryplanner.html · partial indexes https://www.sqlite.org/partialindex.html
- FTS5: https://www.sqlite.org/fts5.html
- Cosign sources ported: `docs/PERFORMANCE_GUARDS.md`, `docs/ASYNC_HOT_PATH_AUDIT.md`, `docs/data-access-audit/READ_WIDTH.md`, `IOS_LOADING_BUDGET.md`, `.agents/skills/cosign-performance`, `convex-performance-audit/references/hot-path-rules.md`
