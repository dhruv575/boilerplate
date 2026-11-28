/**
 * Shared D1 probe for scripts/measure-queries.ts and scripts/check-queries.ts: the Worker called
 * in-process against the LOCAL D1 (wrangler getPlatformProxy, persisted state), with the DB
 * binding wrapped to record every statement's SQL, rows read/written and time.
 */
import { getPlatformProxy } from "wrangler";

import worker from "../../src/server/index";

export type Stat = { sql: string; rowsRead: number; rowsWritten: number; ms: number };
export const probe = { log: [] as Stat[] };

function wrapStmt(stmt: D1PreparedStatement, sql: string): D1PreparedStatement {
  const timed = async <T>(fn: () => Promise<T & { meta?: D1Meta }>) => {
    const t = performance.now();
    const r = await fn();
    probe.log.push({ sql, rowsRead: r.meta?.rows_read ?? 0, rowsWritten: r.meta?.rows_written ?? 0, ms: performance.now() - t });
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
export const rawDb = proxy.env.DB;
export const DB = new Proxy(rawDb, {
  get(target, prop) {
    if (prop === "prepare") return (sql: string) => wrapStmt(target.prepare(sql), sql);
    if (prop === "batch")
      return async (stmts: D1PreparedStatement[]) => {
        const t = performance.now();
        const res = await target.batch(stmts);
        for (const r of res)
          probe.log.push({ sql: "(batch)", rowsRead: r.meta.rows_read, rowsWritten: r.meta.rows_written, ms: (performance.now() - t) / res.length });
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
export const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`http://localhost${path}`, init) as never, env, ctx);

// Sign in as the demo reader (bun run seed:demo) for the personal endpoints.
const login = await call("/api/auth/sign-in/email", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost" },
  body: JSON.stringify({ email: "demo@stxcks.local", password: "stxcks-demo" }),
});
export const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
if (!login.ok) console.warn("demo sign-in failed; personal endpoints will be signed out");

export const one = async <T>(sql: string) => (await rawDb.prepare(sql).first<T>())!;
const art = await one<{ id: number }>("SELECT id FROM article ORDER BY id DESC LIMIT 1");
const pub = await one<{ slug: string; id: number }>(
  "SELECT p.slug, p.id FROM publication p JOIN article a ON a.publication_id = p.id GROUP BY p.id ORDER BY count(*) DESC LIMIT 1",
);
const pubs = (await rawDb.prepare("SELECT id FROM publication LIMIT 3").all<{ id: number }>()).results.map((r) => r.id).join(",");

export const endpoints: [string, string, boolean][] = [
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
  ["Publications list", "/api/publications", false],
  ["Publications by category", "/api/publications?category=Technology", false],
];

export const dispose = () => proxy.dispose();
