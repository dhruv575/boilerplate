import { Hono } from "hono";

import type { AppEnv } from "../env";
import { USER_AGENT } from "../feeds";

/**
 * Cover images are cached in R2 on first view so we don't hotlink Substack's CDN.
 * GET /api/img/:articleId?w=160|320|640|960|1456
 */
export const imageRoutes = new Hono<AppEnv>();

const MAX_BYTES = 4 * 1024 * 1024;

/** Allowed widths for srcset. Anything else snaps to the next size up (bounded cache). */
export const WIDTHS = [160, 320, 640, 960, 1456] as const;
const snap = (w: number) => WIDTHS.find((x) => x >= w) ?? WIDTHS.at(-1)!;

/**
 * Substack serves every post image through its public image CDN, which resizes on
 * request. Ask it for the size we display instead of the multi-megabyte original.
 * Non-Substack hosts are fetched as-is.
 */
export function resizedUrl(url: string, width: number, format: "webp" | "jpg" = "webp", height?: number): string {
  const t = height ? `w_${width},h_${height},c_fill,f_${format},q_auto:good` : `w_${width},c_limit,f_${format},q_auto:good,fl_progressive:steep`;
  try {
    const u = new URL(url);
    if (u.hostname === "substackcdn.com" && u.pathname.startsWith("/image/fetch/")) {
      // /image/fetch/<transforms>/<encoded source>
      const rest = u.pathname.slice("/image/fetch/".length);
      const source = rest.slice(rest.indexOf("/") + 1);
      return `https://substackcdn.com/image/fetch/${t}/${source}`;
    }
    if (u.hostname === "substack-post-media.s3.amazonaws.com") {
      return `https://substackcdn.com/image/fetch/${t}/${encodeURIComponent(url)}`;
    }
  } catch {
    /* fall through */
  }
  return url;
}

imageRoutes.get("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.notFound();
  const width = snap(Number(c.req.query("w")) || 960);
  const key = `covers/${id}/${width}`;
  const headers = { "cache-control": "public, max-age=604800, immutable" };

  const cached = await c.env.BUCKET.get(key);
  if (cached) {
    return new Response(cached.body, {
      headers: { ...headers, "content-type": cached.httpMetadata?.contentType ?? "image/jpeg" },
    });
  }

  const row = await c.env.DB.prepare(`SELECT cover_url FROM article WHERE id = ?`).bind(id).first<{ cover_url: string | null }>();
  if (!row?.cover_url?.startsWith("https://")) return c.notFound();

  // 1) Substack's public image CDN resizes for free with no quota (covers ~all rows).
  // 2) Other hosts: Cloudflare Images `cf.image` when IMAGE_TRANSFORMS=1 (quota-limited;
  //    each result is stored in R2 so a given id+width is transformed once).
  // 3) Otherwise the original bytes.
  const sized = resizedUrl(row.cover_url, width);
  const useCf = sized === row.cover_url && String(c.env.IMAGE_TRANSFORMS) === "1";
  const init: RequestInit<RequestInitCfProperties> = {
    headers: { "user-agent": USER_AGENT },
    signal: AbortSignal.timeout(8000),
    ...(useCf ? { cf: { image: { width, fit: "scale-down", format: "webp", quality: 80 } } } : {}),
  };
  let upstream = await fetch(sized, init).catch(() => null);
  // Transform failed (quota 9422, unsupported, local mock): fall back to the original.
  if (useCf && !upstream?.ok)
    upstream = await fetch(row.cover_url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(8000) }).catch(() => null);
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
