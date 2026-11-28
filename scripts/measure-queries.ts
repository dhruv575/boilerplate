#!/usr/bin/env bun
/**
 * bun scripts/measure-queries.ts [--json out.json] [--explain]
 *
 * Measures D1 work per endpoint against the LOCAL database (run `bun run seed` first for
 * realistic numbers). Calls the Worker in-process and wraps the D1 binding to record, for every
 * statement: rows read (meta.rows_read, what D1 bills on), rows written and time. With
 * --explain it also prints EXPLAIN QUERY PLAN for each distinct statement.
 * See .agents/skills/optimizing-queries/SKILL.md and docs/audit/queries.md.
 */
import { DB, call, cookie, dispose, endpoints, probe, rawDb, type Stat } from "./lib/probe";

const detailAt = process.argv.indexOf("--detail");
const detail = detailAt > 0 ? process.argv[detailAt + 1] : "";
const results: { name: string; path: string; status: number; queries: number; rowsRead: number; rowsWritten: number; ms: number; top: Stat[] }[] = [];
for (const [name, path, auth] of endpoints) {
  await call(path, auth && cookie ? { headers: { cookie } } : undefined); // warm (isolate caches, auth secret)
  probe.log = [];
  const t = performance.now();
  const res = await call(path, auth && cookie ? { headers: { cookie } } : undefined);
  await res.arrayBuffer();
  const ms = performance.now() - t;
  const stats = probe.log;
  if (detail && name.startsWith(detail)) {
    console.log(`
### ${name}`);
    for (const st of stats.filter((x) => x.rowsRead > (process.argv.includes("--all") ? -1 : 100))) {
      console.log(`  ${st.rowsRead} rows ${st.ms.toFixed(1)}ms  ${st.sql.replace(/\s+/g, " ").slice(0, 400)}`);
      if (st.sql !== "(batch)" && process.argv.includes("--explain")) {
        try {
          const plan = await rawDb
            .prepare(`EXPLAIN QUERY PLAN ${st.sql}`)
            .bind(...Array.from({ length: (st.sql.match(/\?\d?/g) ?? []).length }, () => null))
            .all<{ detail: string }>();
          for (const r of plan.results) console.log(`      plan: ${r.detail}`);
        } catch {
          // statements with parameters we can't fake: skip the plan
        }
      }
    }
  }
  results.push({
    name,
    path,
    status: res.status,
    queries: stats.length,
    rowsRead: stats.reduce((n, s) => n + s.rowsRead, 0),
    rowsWritten: stats.reduce((n, s) => n + s.rowsWritten, 0),
    ms,
    top: [...stats].sort((a, b) => b.rowsRead - a.rowsRead).slice(0, 3),
  });
}

// The cron's selection query (the feed fetches themselves are network-bound).
probe.log = [];
await DB.prepare(`SELECT id, url FROM publication ORDER BY coalesce(last_polled_at, 0) ASC LIMIT ?`).bind(45).all();
results.push({
  name: "Cron: pick stalest 45",
  path: "(cron)",
  status: 0,
  queries: 1,
  rowsRead: probe.log[0].rowsRead,
  rowsWritten: 0,
  ms: probe.log[0].ms,
  top: probe.log,
});

const pad = (s: string | number, n: number) => String(s).padEnd(n);
console.log(`${pad("Endpoint", 30)}${pad("status", 7)}${pad("queries", 8)}${pad("rows read", 11)}${pad("written", 8)}ms`);
for (const r of results)
  console.log(`${pad(r.name, 30)}${pad(r.status, 7)}${pad(r.queries, 8)}${pad(r.rowsRead, 11)}${pad(r.rowsWritten, 8)}${r.ms.toFixed(1)}`);

if (process.argv.includes("--top")) {
  for (const r of results) {
    console.log(`\n## ${r.name}`);
    for (const s of r.top) console.log(`  ${s.rowsRead} rows  ${s.sql.replace(/\s+/g, " ").slice(0, 220)}`);
  }
}
const jsonAt = process.argv.indexOf("--json");
if (jsonAt > 0) await Bun.write(process.argv[jsonAt + 1], JSON.stringify(results, null, 2));
await dispose();
