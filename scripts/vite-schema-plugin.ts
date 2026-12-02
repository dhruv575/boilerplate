/**
 * Dev-only Vite plugin for the schema canvas at /schema (src/client/schema). `apply: "serve"`,
 * so `vite build` never sees it; the production Worker 404s /schema (seo.ts, unknown route).
 *
 *   GET /schema                 the SPA shell (served here, before the Worker's SEO 404)
 *   GET /__schema/schema        live local D1 introspection + migration timeline + server queries
 *   GET /__schema/rows?table=   first 20 rows of a table (read-only; secrets masked)
 *   GET|PUT /__schema/layout    card positions, persisted to src/client/schema/layout.json (committed)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";

import type { Connect, Plugin } from "vite";

import type { Migration, SchemaPayload } from "../src/client/schema/model";
import { attribute, attributeTimeline, introspect, migrationFiles, migrationsKey, migrationTimeline, readReport, serverQueries } from "./lib/schema";

const LAYOUT = "src/client/schema/layout.json";
const SECRET = /password|token|secret/i;

type Proxy = Awaited<ReturnType<typeof import("wrangler").getPlatformProxy<Env>>>;

const json = (res: ServerResponse, body: unknown, status = 200) => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
};

export function schemaCanvas(): Plugin {
  let proxy: Promise<Proxy> | null = null;
  let timeline: { key: string; data: Promise<Migration[]> } | null = null;
  const db = async () => {
    // The same persisted local D1 as `bun run dev` and `bun run db:migrate` (.wrangler/state).
    proxy ??= import("wrangler").then((w) => w.getPlatformProxy<Env>({ configPath: "wrangler.jsonc", persist: true }));
    return (await proxy).env.DB;
  };
  const steps = () => {
    const key = migrationsKey();
    if (timeline?.key !== key) timeline = { key, data: migrationTimeline().then(attributeTimeline) };
    return timeline.data;
  };

  return {
    name: "starter-schema-canvas",
    apply: "serve",
    configureServer(server) {
      server.httpServer?.once("close", () => void proxy?.then((p) => p.dispose()));
      const handle = async (req: Connect.IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
        const url = new URL(req.url ?? "/", "http://localhost");
        try {
          if (url.pathname === "/schema" && req.method === "GET") {
            const html = await server.transformIndexHtml("/schema", readFileSync("index.html", "utf8"));
            res.setHeader("content-type", "text/html; charset=utf-8");
            return res.end(html);
          }
          if (!url.pathname.startsWith("/__schema/")) return next();
          const DB = await db();
          if (url.pathname === "/__schema/schema") {
            const [timelineData, current] = await Promise.all([steps(), introspect(DB, { stats: true })]);
            attribute(current, timelineData);
            const applied = new Set(
              (
                await DB.prepare("SELECT name FROM d1_migrations")
                  .all<{ name: string }>()
                  .catch(() => ({ results: [] as { name: string }[] }))
              ).results.map((r) => r.name),
            );
            const payload: SchemaPayload = {
              current,
              migrations: timelineData,
              queries: await serverQueries(DB, new Set(current.tables.map((t) => t.name))),
              reportAt: readReport()?.at ?? null,
              pending: migrationFiles().filter((f) => !applied.has(f)),
            };
            return json(res, payload);
          }
          if (url.pathname === "/__schema/rows") {
            const table = url.searchParams.get("table") ?? "";
            const known = (await introspect(DB)).tables.find((t) => t.name === table);
            if (!known) return json(res, { error: "Unknown table." }, 404);
            const ident = `"${table.replace(/"/g, '""')}"`;
            const rows = (await DB.prepare(`SELECT * FROM ${ident} LIMIT 20`).all<Record<string, unknown>>()).results;
            const masked = rows.map((r) =>
              Object.fromEntries(
                Object.entries(r).map(([k, v]) => {
                  const secret = SECRET.test(k) || (table === "app_meta" && k === "value" && SECRET.test(String(r.key)));
                  if (secret && v != null) return [k, "(hidden)"];
                  return [k, typeof v === "string" && v.length > 120 ? `${v.slice(0, 120)}...` : v];
                }),
              ),
            );
            return json(res, { columns: known.columns.map((c) => c.name), rows: masked });
          }
          if (url.pathname === "/__schema/layout") {
            if (req.method === "PUT") {
              let body = "";
              for await (const chunk of req) body += chunk;
              const positions = JSON.parse(body) as Record<string, { x: number; y: number }>;
              const sorted = Object.fromEntries(
                Object.keys(positions)
                  .sort()
                  .map((k) => [k, { x: Math.round(positions[k]!.x), y: Math.round(positions[k]!.y) }]),
              );
              writeFileSync(LAYOUT, `${JSON.stringify(sorted, null, 2)}\n`);
              return json(res, { ok: true });
            }
            return json(res, existsSync(LAYOUT) ? JSON.parse(readFileSync(LAYOUT, "utf8")) : {});
          }
          return json(res, { error: "Not found." }, 404);
        } catch (err) {
          return json(res, { error: (err as Error).message }, 500);
        }
      };
      server.middlewares.use((req, res, next) => void handle(req, res, next).catch(next));
    },
    // Card positions are data, not code: don't full-reload the canvas when they are saved.
    handleHotUpdate({ file }) {
      if (file.replaceAll("\\", "/").endsWith(LAYOUT)) return [];
    },
  };
}
