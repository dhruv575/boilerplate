/*
 * Posts: what people write. Title, body, optional image (R2), ratings with notes.
 *
 *   POST   /api/posts                     { title, body }            -> { id }
 *   GET    /api/posts/:id                 PostDetail
 *   PATCH  /api/posts/:id                 { title?, body? }          (author)
 *   DELETE /api/posts/:id                                             (author)
 *   PUT    /api/posts/:id/image           raw image body (webp/jpeg/png, <= 2 MB) (author)
 *   DELETE /api/posts/:id/image                                       (author)
 *   GET    /api/posts/:id/image/:ver      public image bytes (immutable)
 *   PUT    /api/posts/:id/rating          { stars, note? }
 *   DELETE /api/posts/:id/rating
 */
import { Hono } from "hono";

import { BODY_MAX, NOTE_MAX, type PostDetail, type ReaderNote, TITLE_MAX } from "../../shared/types";
import { clean, posts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { readImage } from "./profile";

export const postRoutes = new Hono<AppEnv>();

function postId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "Post not found.");
  return id;
}

export function validatePost(body: unknown, partial = false): { title?: string; body?: string } {
  const b = (body ?? {}) as { title?: unknown; body?: unknown };
  const out: { title?: string; body?: string } = {};
  if (!partial || b.title !== undefined) {
    const title = clean(b.title);
    if (!title) throw new HttpError(422, "Give your post a title.");
    if (title.length > TITLE_MAX) throw new HttpError(422, `Keep titles to ${TITLE_MAX} characters.`);
    out.title = title;
  }
  if (!partial || b.body !== undefined) {
    if (b.body != null && typeof b.body !== "string") throw new HttpError(422, "Body must be text.");
    const text = clean(b.body ?? "", true);
    if (text.length > BODY_MAX) throw new HttpError(422, `Keep posts to ${BODY_MAX.toLocaleString("en-US")} characters.`);
    out.body = text;
  }
  return out;
}

export function validateRating(body: unknown): { stars: number; note: string | null } {
  const b = (body ?? {}) as { stars?: unknown; note?: unknown };
  const stars = b.stars;
  if (typeof stars !== "number" || !Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new HttpError(422, "Stars must be a whole number from 1 to 5.");
  }
  let note: string | null = null;
  if (b.note != null) {
    if (typeof b.note !== "string") throw new HttpError(422, "Note must be text.");
    note = clean(b.note) || null;
    if (note && note.length > NOTE_MAX) throw new HttpError(422, `Keep notes to ${NOTE_MAX} characters.`);
  }
  return { stars, note };
}

async function ownPost(db: D1Database, id: number, userId: string) {
  const row = await db.prepare(`SELECT user_id, image_key FROM post WHERE id = ?`).bind(id).first<{ user_id: string; image_key: string | null }>();
  if (!row) throw new HttpError(404, "Post not found.");
  if (row.user_id !== userId) throw new HttpError(403, "Only the author can change this post.");
  return row;
}

postRoutes.post("/", async (c) => {
  const user = requireUser(c);
  const { title, body } = validatePost(await c.req.json().catch(() => null));
  const now = Date.now();
  const row = await c.env.DB.prepare(`INSERT INTO post (user_id, title, body, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) RETURNING id`)
    .bind(user.id, title, body, now)
    .first<{ id: number }>();
  return c.json({ id: row!.id }, 201);
});

postRoutes.get("/:id", async (c) => {
  const id = postId(c.req.param("id"));
  const user = c.get("user");
  const db = c.env.DB;
  const [[card], full, dist, notes, mine] = await Promise.all([
    posts(db, user?.id, "WHERE p.id = ?2", id),
    db.prepare(`SELECT body, user_id FROM post WHERE id = ?`).bind(id).first<{ body: string; user_id: string }>(),
    db.prepare(`SELECT stars, count(*) AS n FROM rating WHERE post_id = ? GROUP BY stars`).bind(id).all<{ stars: number; n: number }>(),
    db
      .prepare(
        `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image
         FROM rating r JOIN "user" u ON u.id = r.user_id
         WHERE r.post_id = ? AND r.note IS NOT NULL AND r.note != ''
         ORDER BY r.created_at DESC LIMIT 20`,
      )
      .bind(id)
      .all<{ stars: number; note: string; created_at: number; name: string; handle: string | null; image: string | null }>(),
    user ? db.prepare(`SELECT note FROM rating WHERE post_id = ? AND user_id = ?`).bind(id, user.id).first<{ note: string | null }>() : null,
  ]);
  if (!card || !full) throw new HttpError(404, "Post not found.");
  const distribution: PostDetail["distribution"] = [0, 0, 0, 0, 0];
  for (const r of dist.results) distribution[r.stars - 1] = r.n;
  const detail: PostDetail = {
    ...card,
    body: full.body,
    distribution,
    notes: notes.results.map((n): ReaderNote => ({
      stars: n.stars,
      note: n.note,
      createdAt: n.created_at,
      user: { name: n.name, handle: n.handle, image: n.image },
    })),
    myNote: mine?.note ?? null,
    isOwner: user?.id === full.user_id,
  };
  return c.json(detail);
});

postRoutes.patch("/:id", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const v = validatePost(await c.req.json().catch(() => null), true);
  if (v.title === undefined && v.body === undefined) throw new HttpError(422, "Nothing to update.");
  await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`UPDATE post SET title = coalesce(?2, title), body = coalesce(?3, body), updated_at = ?4 WHERE id = ?1`)
    .bind(id, v.title ?? null, v.body ?? null, Date.now())
    .run();
  return c.json({ ok: true });
});

postRoutes.delete("/:id", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const row = await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`DELETE FROM post WHERE id = ?`).bind(id).run();
  if (row.image_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.image_key));
  return c.json({ ok: true });
});

/* ---------- Images (R2) ---------- */

postRoutes.put("/:id/image", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const { bytes, type } = await readImage(c);
  const row = await ownPost(c.env.DB, id, user.id);
  const ver = Date.now().toString(36);
  const key = `posts/${id}/${ver}`;
  await c.env.BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  await c.env.DB.prepare(`UPDATE post SET image_key = ?, updated_at = ? WHERE id = ?`).bind(key, Date.now(), id).run();
  if (row.image_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.image_key));
  return c.json({ image: `/api/posts/${id}/image/${ver}` });
});

postRoutes.delete("/:id/image", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const row = await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`UPDATE post SET image_key = NULL WHERE id = ?`).bind(id).run();
  if (row.image_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.image_key));
  return c.json({ image: null });
});

postRoutes.get("/:id/image/:ver", async (c) => {
  const obj = await c.env.BUCKET.get(`posts/${postId(c.req.param("id"))}/${c.req.param("ver")}`);
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: { "content-type": obj.httpMetadata?.contentType ?? "image/webp", "cache-control": "public, max-age=31536000, immutable" },
  });
});

/* ---------- Ratings ---------- */

async function ensurePost(db: D1Database, id: number) {
  const hit = await db.prepare(`SELECT 1 FROM post WHERE id = ?`).bind(id).first();
  if (!hit) throw new HttpError(404, "Post not found.");
}

postRoutes.put("/:id/rating", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const { stars, note } = validateRating(await c.req.json().catch(() => null));
  await ensurePost(c.env.DB, id);
  await c.env.DB.prepare(
    `INSERT INTO rating (user_id, post_id, stars, note, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?5)
     ON CONFLICT (user_id, post_id) DO UPDATE SET stars = excluded.stars, note = excluded.note, updated_at = excluded.updated_at`,
  )
    .bind(user.id, id, stars, note, Date.now())
    .run();
  return c.json({ ok: true, stars, note });
});

postRoutes.delete("/:id/rating", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  await c.env.DB.prepare(`DELETE FROM rating WHERE user_id = ? AND post_id = ?`).bind(user.id, id).run();
  return c.json({ ok: true });
});
