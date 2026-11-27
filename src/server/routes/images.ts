import { Hono } from "hono";
import type { AppEnv } from "../env";
import { USER_AGENT } from "../feeds";

/**
 * Cover images are cached in R2 on first view so we don't hotlink Substack's CDN.
 * GET /api/img/:articleId
 */
export const imageRoutes = new Hono<AppEnv>();

const MAX_BYTES = 4 * 1024 * 1024;

imageRoutes.get("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.notFound();
  const key = `covers/${id}`;
  const headers = { "cache-control": "public, max-age=604800, immutable" };

  const cached = await c.env.BUCKET.get(key);
  if (cached) {
    return new Response(cached.body, {
      headers: { ...headers, "content-type": cached.httpMetadata?.contentType ?? "image/jpeg" },
    });
  }

  const row = await c.env.DB.prepare(`SELECT cover_url FROM article WHERE id = ?`).bind(id).first<{ cover_url: string | null }>();
  if (!row?.cover_url || !row.cover_url.startsWith("https://")) return c.notFound();

  const upstream = await fetch(row.cover_url, {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  const type = upstream?.headers.get("content-type") ?? "";
  if (!upstream?.ok || !type.startsWith("image/")) return c.notFound();
  const bytes = await upstream.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) return c.redirect(row.cover_url, 302);

  c.executionCtx.waitUntil(
    Promise.all([
      c.env.BUCKET.put(key, bytes, { httpMetadata: { contentType: type } }),
      c.env.DB.prepare(`UPDATE article SET cover_key = ? WHERE id = ?`).bind(key, id).run(),
    ]),
  );
  return new Response(bytes, { headers: { ...headers, "content-type": type } });
});
