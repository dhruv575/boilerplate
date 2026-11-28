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
import { getPlatformProxy } from "wrangler";

import worker from "../src/server/index";

type Stat = { sql: string; rowsRead: number; rowsWritten: number; ms: number };
let log: Stat[] = [];

function wrapStmt(stmt: D1PreparedStatement, sql: string): D1PreparedStatement {
  const timed = async <T>(fn: () => Promise<T & { meta?: D1Meta }>) => {
    const t = performance.now();
    const r = await fn();
    log.push({ sql, rowsRead: r.meta?.rows_read ?? 0, rowsWritten: r.meta?.rows_written ?? 0, ms: performance.now() - t });
    return r;
  };
  return new Proxy(stmt, {
    get(target, prop) {
      if (prop === "bind") return (...args: unknown[]) => wrapStmt(target.bind(...args), sql);
      if (prop === "all" || prop === "run") return () => timed(() => (target as unknown as Record<string, () => Promise<D1Result>>)[prop]());
      if (prop === "first")
        return async (col?: string) => {
          const r = await timed(() => target.all<Record<string, unknown>>());
          const row = r.results[0] ?? null;
          return col ? (row?.[col] ?? null) : row;
        };
      if (prop === "raw") return (opts?: { columnNames?: boolean }) => timed(() => target.raw(opts as never) as never);
      const v = Reflect.get(target, prop);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

const proxy = await getPlatformProxy<Env>({ configPath: "wrangler.jsonc", persist: true });
const rawDb = proxy.env.DB;
const DB = new Proxy(rawDb, {
  get(target, prop) {
    if (prop === "prepare") return (sql: string) => wrapStmt(target.prepare(sql), sql);
    if (prop === "batch")
      return async (stmts: D1PreparedStatement[]) => {
        const t = performance.now();
        const res = await target.batch(stmts);
        for (const r of res)
          log.push({ sql: "(batch)", rowsRead: r.meta.rows_read, rowsWritten: r.meta.rows_written, ms: (performance.now() - t) / res.length });
        return res;
      };
    const v = Reflect.get(target, prop);
    return typeof v === "function" ? v.bind(target) : v;
  },
});
const assets = {
  fetch: async () => new Response("<!doctype html><html><head><title>x</title></head><body></body></html>", { headers: { "content-type": "text/html" } }),
};
const env = { ...proxy.env, DB, ASSETS: assets, AUTO_SEED: "0", BETTER_AUTH_SECRET: "measure-secret-measure-secret-0123456789" } as unknown as Env;
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`http://localhost${path}`, init) as never, env, ctx);

// Sign in as the demo reader (bun run seed:demo) for the personal endpoints.
const login = await call("/api/auth/sign-in/email", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost" },
  body: JSON.stringify({ email: "demo@stxcks.local", password: "stxcks-demo" }),
});
const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
if (!login.ok) console.warn("demo sign-in failed; personal endpoints will be signed out");

const one = async <T>(sql: string) => (await rawDb.prepare(sql).first<T>())!;
const art = await one<{ id: number }>("SELECT id FROM article ORDER BY id DESC LIMIT 1");
const pub = await one<{ slug: string; id: number }>(
  "SELECT p.slug, p.id FROM publication p JOIN article a ON a.publication_id = p.id GROUP BY p.id ORDER BY count(*) DESC LIMIT 1",
);
const pubs = (await rawDb.prepare("SELECT id FROM publication LIMIT 3").all<{ id: number }>()).results.map((r) => r.id).join(",");

const endpoints: [string, string, boolean][] = [
  ["Discover (signed out)", "/api/discover", false],
  ["Discover (signed in)", "/api/discover", true],
  ["Article", `/api/articles/${art.id}`, true],
  ["Publication", `/api/publications/${pub.slug}`, true],
  ["Category", "/api/categories/Technology", false],
  ["Search", "/api/search?q=climate", false],
  ["Shelves", "/api/me/shelves", true],
  ["Following", "/api/me/following", true],
  ["Profile", "/api/users/demo", true],
  ["Me profile", "/api/me/profile", true],
  ["Onboarding publications", "/api/onboarding/publications?topics=Technology,Science,Culture", true],
  ["Onboarding articles", `/api/onboarding/articles?pubs=${pubs}`, true],
  ["Session", "/api/session", true],
  ["Friends inbox", "/api/me/friends", true],
  ["Friends badge", "/api/me/friends/badge", true],
  ["Article page HTML (SEO)", `/a/${art.id}`, false],
  ["Publication page HTML (SEO)", `/p/${pub.slug}`, false],
  ["Sitemap index", "/sitemap.xml", false],
  ["Sitemap articles", "/sitemaps/articles-1.xml", false],
  ["Sitemap publications", "/sitemaps/publications-1.xml", false],
];

const detailAt = process.argv.indexOf("--detail");
const detail = detailAt > 0 ? process.argv[detailAt + 1] : "";
const results: { name: string; path: string; status: number; queries: number; rowsRead: number; rowsWritten: number; ms: number; top: Stat[] }[] = [];
for (const [name, path, auth] of endpoints) {
  await call(path, auth && cookie ? { headers: { cookie } } : undefined); // warm (isolate caches, auth secret)
  log = [];
  const t = performance.now();
  const res = await call(path, auth && cookie ? { headers: { cookie } } : undefined);
  await res.arrayBuffer();
  const ms = performance.now() - t;
  const stats = log;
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
log = [];
await DB.prepare(`SELECT id, url FROM publication ORDER BY coalesce(last_polled_at, 0) ASC LIMIT ?`).bind(45).all();
results.push({ name: "Cron: pick stalest 45", path: "(cron)", status: 0, queries: 1, rowsRead: log[0].rowsRead, rowsWritten: 0, ms: log[0].ms, top: log });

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
await proxy.dispose();
