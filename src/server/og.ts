/*
 * Per-page Open Graph cards: /og/p/:id.png (posts), /og/u/:handle.png (people), 1200x630.
 *
 * Rendered on first request (satori + resvg wasm, og-render.ts) and stored in R2 under a key
 * that includes a hash of the card's data, so an edited post or a new avatar makes a new card and
 * old ones are simply never asked for again. If rendering fails (e.g. the Free plan's CPU
 * limit), the route redirects to the default /og.jpg.
 */
import { Hono } from "hono";

import { coverUrl } from "./db";
import type { AppEnv } from "./env";
import { type El, postCard, userCard } from "./og-cards";
import { profileCounts } from "./routes/people";

export const og = new Hono<AppEnv>();
/** Bump when a card layout changes: every card gets a new R2 key. */
const LAYOUT = 5;
const CACHE = "public, max-age=86400, stale-while-revalidate=604800";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** Image -> data URI that satori can decode (JPEG or PNG only; WebP uploads fall back to a generated tone). */
async function dataUri(env: Env, ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null;
  try {
    let type = "";
    let buf: ArrayBuffer;
    if (ref.startsWith("https://")) {
      const res = await fetch(ref, { signal: AbortSignal.timeout(4000) });
      type = res.headers.get("content-type") ?? "";
      if (!res.ok) return null;
      buf = await res.arrayBuffer();
    } else {
      // Our own R2 objects: avatars/<uid>/<ver> or posts/<id>/<ver>.
      const key = ref.replace(/^\/api\/avatars\//, "avatars/").replace(/^\/api\/posts\/(\d+)\/cover\//, "posts/$1/");
      const obj = await env.BUCKET.get(key);
      if (!obj) return null;
      type = obj.httpMetadata?.contentType ?? "";
      buf = await obj.arrayBuffer();
    }
    if (!/^image\/(jpeg|png)/.test(type) || buf.byteLength > 1_500_000) return null;
    const bytes = new Uint8Array(buf);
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
  const site = env.APP_NAME || "Starter";
  if (kind === "p" && /^\d+$/.test(id)) {
    const p = await db
      .prepare(
        `SELECT p.id, p.title, p.subtitle, p.cover_key, p.reading_minutes, p.published_at, u.name AS author, u.image AS avatar
         FROM post p JOIN "user" u ON u.id = p.user_id WHERE p.id = ? AND p.status = 'published'`,
      )
      .bind(Number(id))
      .first<{
        id: number;
        title: string;
        subtitle: string;
        cover_key: string | null;
        reading_minutes: number;
        published_at: number | null;
        author: string;
        avatar: string | null;
      }>();
    if (!p) return null;
    return {
      key: `og/v${LAYOUT}/p/${p.id}-${hash(JSON.stringify([site, p.title, p.subtitle, p.cover_key, p.author, p.avatar, p.reading_minutes, p.published_at]))}.png`,
      fallback: "/og.jpg",
      build: async () => {
        const [image, avatar] = await Promise.all([dataUri(env, coverUrl(p.cover_key)), dataUri(env, p.avatar)]);
        return postCard({
          site,
          title: p.title,
          subtitle: p.subtitle,
          author: p.author,
          avatar,
          image,
          readingMinutes: p.reading_minutes,
          publishedAt: p.published_at,
        });
      },
    };
  }
  if (kind === "u") {
    const u = await db.prepare(`SELECT id, name, handle, image FROM "user" WHERE handle = ?`).bind(id.toLowerCase()).first<{
      id: string;
      name: string;
      handle: string;
      image: string | null;
    }>();
    if (!u) return null;
    const c = await profileCounts(db, u.id);
    return {
      key: `og/v${LAYOUT}/u/${u.handle}-${hash(JSON.stringify([site, u.name, u.image, c.posts, c.followers, c.following]))}.png`,
      fallback: "/og.jpg",
      build: async () => {
        const avatar = await dataUri(env, u.image);
        return userCard({ site, name: u.name, handle: u.handle, avatar, posts: c.posts, followers: c.followers, following: c.following });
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
