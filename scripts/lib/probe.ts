/**
 * Shared D1 probe for scripts/measure-queries.ts and scripts/check-queries.ts: the Worker called
 * in-process against the LOCAL D1 (wrangler getPlatformProxy, persisted state), with the DB
 * binding wrapped to record every statement's SQL, rows read/written and time.
 */
import { getPlatformProxy } from "wrangler";

import worker from "../../src/server/index";
import { pageLoader } from "../../src/server/pages";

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
const env = { ...proxy.env, DB, ASSETS: assets, BETTER_AUTH_SECRET: "measure-secret-measure-secret-0123456789" } as unknown as Env;
const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const PAGE_KEYS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^\/p\/(\d+)$/, (m) => `/posts/${m[1]}`],
  [/^\/u\/([^/]+)$/, (m) => `/users/${m[1]}`],
];
/** API and SEO routes go through the Worker; page paths run the server page loader (the D1 work of an SSR render). */
export const call = async (path: string, init?: RequestInit) => {
  const req = new Request(`http://localhost${path}`, init);
  for (const [re, key] of PAGE_KEYS) {
    const m = path.match(re);
    if (!m) continue;
    const { page, init: res } = await pageLoader(env, ctx)({ request: req, url: new URL(req.url) }, key(m));
    return Response.json(page, res);
  }
  return worker.fetch(req as never, env, ctx);
};

// Sign in as the demo user (bun run seed:demo) for the personal endpoints.
const login = await call("/api/auth/sign-in/email", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "http://localhost" },
  body: JSON.stringify({ email: "demo@example.com", password: "starter-demo" }),
});
export const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
if (!login.ok) console.warn("demo sign-in failed; personal endpoints will be signed out");

export const one = async <T>(sql: string) => (await rawDb.prepare(sql).first<T>())!;
const post = await one<{ id: number }>("SELECT id FROM post ORDER BY rating_count DESC, id LIMIT 1");
const col = await one<{ id: number }>("SELECT id FROM collection ORDER BY item_count DESC LIMIT 1");

export const endpoints: [string, string, boolean][] = [
  ["Feed (signed out)", "/api/feed", false],
  ["Feed (signed in)", "/api/feed", true],
  ["Post", `/api/posts/${post.id}`, true],
  ["Search", "/api/search?q=city", false],
  ["Profile", "/api/users/maya", true],
  ["Followers", "/api/users/maya/followers", false],
  ["Collection", `/api/collections/${col.id}`, true],
  ["My collections", `/api/me/collections?post=${post.id}`, true],
  ["Me profile", "/api/me/profile", true],
  ["Session", "/api/session", true],
  ["Post page SSR (SEO + data)", `/p/${post.id}`, false],
  ["Profile page SSR (SEO + data)", "/u/maya", false],
  ["Sitemap index", "/sitemap.xml", false],
  ["Sitemap posts", "/sitemaps/posts-1.xml", false],
  ["Sitemap users", "/sitemaps/users-1.xml", false],
];

export const dispose = () => proxy.dispose();
