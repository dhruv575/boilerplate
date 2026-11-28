/*
 * Per-page Open Graph cards: /og/a/:id.png, /og/p/:slug.png, /og/u/:handle.png (1200x630).
 *
 * Rendered on first request (satori + resvg wasm, og-render.ts) and stored in R2 under a key
 * that includes a hash of the card's data, so a new rating/post/avatar makes a new card and
 * old ones are simply never asked for again. If rendering fails (e.g. the Free plan's CPU
 * limit), the route redirects to a sensible image instead: the article cover, the
 * publication logo, or the default /og.jpg.
 */
import { Hono } from "hono";
import type { AppEnv } from "./env";
import { USER_AGENT } from "./feeds";
import { articleCard, type El, pubCard, userCard } from "./og-cards";
import { resizedUrl } from "./routes/images";

export const og = new Hono<AppEnv>();
/** Bump when a card layout changes: every card gets a new R2 key. */
const LAYOUT = 3;
const CACHE = "public, max-age=86400, stale-while-revalidate=604800";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Remote image -> data URI that satori can decode (JPEG via Substack's CDN when possible). */
async function dataUri(url: string | null | undefined, w: number, h?: number): Promise<string | null> {
  if (!url?.startsWith("https://")) return null;
  const sized = resizedUrl(url, w, "jpg", h);
  try {
    const res = await fetch(sized, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(jpeg|png)/.test(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > 1_500_000) return null;
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(bin)}`;
  } catch {
    return null;
  }
}

async function fonts(env: Env, origin: string) {
  const get = async (f: string) => (await env.ASSETS.fetch(new Request(`${origin}/og-fonts/${f}`))).arrayBuffer();
  const [regular, semibold] = await Promise.all([get("Geist-Regular.ttf"), get("Geist-SemiBold.ttf")]);
  return { regular, semibold };
}

type Plan = { key: string; fallback: string; build: () => Promise<El> } | null;

async function plan(env: Env, kind: string, id: string): Promise<Plan> {
  const db = env.DB;
  if (kind === "a" && /^\d+$/.test(id)) {
    const a = await db
      .prepare(
        `SELECT a.id, a.title, a.cover_url, p.name AS pub, p.image AS logo,
                (SELECT avg(stars) FROM rating r WHERE r.article_id = a.id) AS avg,
                (SELECT count(*) FROM rating r WHERE r.article_id = a.id) AS n
         FROM article a JOIN publication p ON p.id = a.publication_id WHERE a.id = ?`,
      )
      .bind(Number(id))
      .first<{ id: number; title: string; cover_url: string | null; pub: string; logo: string | null; avg: number | null; n: number }>();
    if (!a) return null;
    return {
      key: `og/v${LAYOUT}/a/${a.id}-${hash(JSON.stringify([a.title, a.cover_url, a.n, a.avg?.toFixed(1)]))}.png`,
      fallback: a.cover_url ? `/api/img/${a.id}?w=1456` : "/og.jpg",
      build: async () => {
        const [cover, pubLogo] = await Promise.all([dataUri(a.cover_url, 500, 630), dataUri(a.logo, 72, 72)]);
        return articleCard({ title: a.title, publication: a.pub, pubLogo, cover, avg: a.avg, count: a.n });
      },
    };
  }
  if (kind === "p") {
    const p = await db
      .prepare(
        `SELECT p.id, p.name, p.category, p.image, (SELECT count(*) FROM article a WHERE a.publication_id = p.id) AS n,
                (SELECT max(id) FROM article a WHERE a.publication_id = p.id) AS latest
         FROM publication p WHERE p.slug = ?`,
      )
      .bind(id)
      .first<{ id: number; name: string; category: string; image: string | null; n: number; latest: number | null }>();
    if (!p) return null;
    return {
      key: `og/v${LAYOUT}/p/${id}-${hash(JSON.stringify([p.name, p.image, p.n, p.latest]))}.png`,
      fallback: p.image?.startsWith("https://") ? p.image : "/og.jpg",
      build: async () => {
        const { results } = await db
          .prepare(`SELECT cover_url FROM article WHERE publication_id = ? AND cover_url IS NOT NULL ORDER BY published_at DESC LIMIT 3`)
          .bind(p.id)
          .all<{ cover_url: string }>();
        const [logo, ...covers] = await Promise.all([dataUri(p.image, 224, 224), ...results.map((r) => dataUri(r.cover_url, 688, 344))]);
        return pubCard({ name: p.name, category: p.category, logo, posts: p.n, covers });
      },
    };
  }
  if (kind === "u") {
    const u = await db
      .prepare(
        `SELECT u.id, u.name, u.handle, u.image,
                (SELECT count(*) FROM rating r WHERE r.user_id = u.id) AS ratings,
                (SELECT count(*) FROM rating r WHERE r.user_id = u.id AND r.note IS NOT NULL AND r.note != '') AS notes,
                (SELECT count(*) FROM follow f WHERE f.user_id = u.id) AS following
         FROM "user" u WHERE u.handle = ?`,
      )
      .bind(id.toLowerCase())
      .first<{ id: string; name: string; handle: string; image: string | null; ratings: number; notes: number; following: number }>();
    if (!u) return null;
    return {
      key: `og/v${LAYOUT}/u/${u.handle}-${hash(JSON.stringify([u.name, u.image, u.ratings, u.notes, u.following]))}.png`,
      fallback: "/og.jpg",
      build: async () => {
        // Avatars are stored as WebP in R2, which satori can't decode: OAuth (https) images
        // are fetched as JPEG; uploaded avatars use the initials disc.
        const avatar = await dataUri(u.image, 336, 336);
        return userCard({ name: u.name, handle: u.handle, avatar, ratings: u.ratings, notes: u.notes, following: u.following });
      },
    };
  }
  return null;
}

og.get("/og/:kind/:file", async (c) => {
  const kind = c.req.param("kind");
  const file = c.req.param("file");
  if (!file.endsWith(".png")) return c.notFound();
  const p = await plan(c.env, kind, decodeURIComponent(file.slice(0, -4)));
  if (!p) return c.notFound();

  const hit = await c.env.BUCKET.get(p.key);
  if (hit) return new Response(hit.body, { headers: { "content-type": "image/png", "cache-control": CACHE } });

  try {
    const { renderPng } = await import("./og-render");
    const png = await renderPng(await p.build(), await fonts(c.env, new URL(c.req.url).origin));
    c.executionCtx.waitUntil(c.env.BUCKET.put(p.key, png, { httpMetadata: { contentType: "image/png" } }));
    return new Response(png as Uint8Array<ArrayBuffer>, { headers: { "content-type": "image/png", "cache-control": CACHE } });
  } catch (err) {
    console.warn("og render failed", kind, file, (err as Error).stack);
    return c.redirect(p.fallback, 302);
  }
});
