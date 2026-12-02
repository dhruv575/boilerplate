---
name: optimizing-queries
description: Rules for every D1 (SQLite) read and write: bounded reads, indexes and EXPLAIN QUERY PLAN, no per-row subqueries on hot paths, denormalized counters, keyset pagination, batching, parallel reads, FTS5, caching, and the Free plan's rows-read budget. Use when adding or changing any SQL, an API route that reads data, a list/feed/count, a cron job, or when an endpoint is slow or D1 usage is high.
---

# Optimizing queries

D1 bills **rows read** (Free: 5M/day): every row SQLite touches, not rows returned. Measure with `bun scripts/measure-queries.ts` (`--detail <name> --explain`); results live in `docs/audit/queries.md`.

## Rules

- **Q1–Q3 Budget, measure, read the plan.** Interactive reads < 5k rows, detail pages < 500; over budget needs a reason in the audit. Measure before and after (rows read, statements, ms). `EXPLAIN QUERY PLAN` every new query: `SEARCH … USING INDEX` is good; `SCAN` on a big table, `TEMP B-TREE` over many rows or `CORRELATED SCALAR SUBQUERY` are findings.
- **Q4 Bounded.** Every list has a `LIMIT`; no load-all-then-slice.
- **Q5 No per-row subqueries on lists.** Use a denormalized column or one grouped query joined in.
- **Q6 Filter and sort on one composite index of the walked table** (copy `category` onto `article`, index `(category, published_at DESC)`).
- **Q7 Only needed columns**; one shared card shape (`ARTICLE_SELECT`); no `SELECT *`.
- **Q8 Denormalize hot counts with triggers** plus a drift test (`test/counters.test.ts`).
- **Q9 No whole-table `COUNT(*)` on request paths**; use a `counter` row or a small indexed scope.
- **Q10 Partial indexes for "has any" filters** (`… WHERE rating_count > 0`).
- **Q11/Q12 Keyset over OFFSET**, small pages on phones.
  - Do: `WHERE (published_at, id) < (?, ?) ORDER BY published_at DESC, id DESC LIMIT 20`. Don't: `LIMIT 20 OFFSET 400`.
- **Q13 Independent reads in `Promise.all`**; cap fan-out at 8.
- **Q14 Batch writes** with `db.batch`; chunk bulk inserts under D1's 100 KB / 100-parameter limits; pass lists as `json_each(?)`.
- **Q15 No N+1**: fetch the set with `IN`/`json_each` or a join.
- **Q16 Build expensive clients once per isolate** (memoized `createAuth`, cookie-cached sessions).
- **Q17 FTS5 for text search** (`MATCH`, `bm25()`, `LIMIT` inside); `LIKE '%x%'` only on small tables.
- **Q18 The client cache is the first cache**: tabs and filters reuse cached data; mutations invalidate narrowly.
- **Q19/Q20 Edge/R2 caches** have an owner, key, lifetime and invalidation rule; never cache private data in a shared cache; no `Date.now()` in keys.
- **Q21 Cron work in bounded, index-driven batches** within the subrequest budget.
- **Q22 Schema changes**: migration, `bun run db:migrate`, check `/schema`, `bun run schema:docs` (`verify` fails while `docs/schema.md` is stale).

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

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `scripts/measure-queries.ts`, `docs/audit/queries.md`, `migrations/0005_counters.sql`, `test/counters.test.ts`.
