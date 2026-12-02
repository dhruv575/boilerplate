/*
 * Posts: long-form writing. New posts start as drafts; publishing makes them public (now, or
 * at a scheduled time the cron honours). Cover image in R2, likes, flat comments.
 *
 *   POST   /api/posts                     { title, subtitle?, body? }     -> { id } (a draft)
 *   GET    /api/posts/:id                 PostDetail (drafts and scheduled: author only)
 *   PATCH  /api/posts/:id                 { title?, subtitle?, body? }    (author)
 *   DELETE /api/posts/:id                                                  (author)
 *   POST   /api/posts/:id/publish         { at? }  now, or schedule for `at` (ms, future) (author)
 *   POST   /api/posts/:id/unpublish       back to draft                   (author)
 *   PUT    /api/posts/:id/cover           raw image body (webp/jpeg/png, <= 2 MB) (author)
 *   DELETE /api/posts/:id/cover                                            (author)
 *   GET    /api/posts/:id/cover/:ver      public image bytes (immutable)
 *   PUT    /api/posts/:id/like            DELETE /api/posts/:id/like
 *   POST   /api/posts/:id/comments        { body } -> Comment
 *   DELETE /api/posts/:id/comments/:cid   (comment author or post author)
 */
import { Hono } from "hono";

import { readingMinutes, renderMarkdown } from "../../shared/markdown";
import { BODY_MAX, COMMENT_MAX, type Comment, type PostDetail, SUBTITLE_MAX, TITLE_MAX } from "../../shared/types";
import { clean, posts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { readImage } from "./profile";

export const postRoutes = new Hono<AppEnv>();

function postId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "Post not found.");
  return id;
}

export interface PostInput {
  title?: string;
  subtitle?: string;
  body?: string;
}

export function validatePost(body: unknown, partial = false): PostInput {
  const b = (body ?? {}) as { title?: unknown; subtitle?: unknown; body?: unknown };
  const out: PostInput = {};
  if (!partial || b.title !== undefined) {
    const title = clean(b.title);
    if (!title) throw new HttpError(422, "Give your post a title.");
    if (title.length > TITLE_MAX) throw new HttpError(422, `Keep titles to ${TITLE_MAX} characters.`);
    out.title = title;
  }
  if (b.subtitle !== undefined) {
    if (b.subtitle != null && typeof b.subtitle !== "string") throw new HttpError(422, "Subtitle must be text.");
    const subtitle = clean(b.subtitle ?? "");
    if (subtitle.length > SUBTITLE_MAX) throw new HttpError(422, `Keep subtitles to ${SUBTITLE_MAX} characters.`);
    out.subtitle = subtitle;
  }
  if (b.body !== undefined) {
    if (b.body != null && typeof b.body !== "string") throw new HttpError(422, "Body must be text.");
    const text = clean(b.body ?? "", true);
    if (text.length > BODY_MAX) throw new HttpError(422, `Keep posts to ${BODY_MAX.toLocaleString("en-US")} characters.`);
    out.body = text;
  }
  return out;
}

export function validateComment(body: unknown): string {
  const raw = (body ?? {}) as { body?: unknown };
  if (typeof raw.body !== "string") throw new HttpError(422, "Write something first.");
  const text = clean(raw.body, true);
  if (!text) throw new HttpError(422, "Write something first.");
  if (text.length > COMMENT_MAX) throw new HttpError(422, `Keep comments to ${COMMENT_MAX.toLocaleString("en-US")} characters.`);
  return text;
}

interface PostMeta {
  user_id: string;
  cover_key: string | null;
  status: string;
}

async function ownPost(db: D1Database, id: number, userId: string) {
  const row = await db.prepare(`SELECT user_id, cover_key, status FROM post WHERE id = ?`).bind(id).first<PostMeta>();
  if (!row) throw new HttpError(404, "Post not found.");
  if (row.user_id !== userId) throw new HttpError(403, "Only the author can change this post.");
  return row;
}

/** A post the viewer may see: published, or their own. Unpublished posts are a 404 to everyone else. */
async function visiblePost(db: D1Database, id: number, viewerId: string | undefined) {
  const row = await db.prepare(`SELECT user_id, cover_key, status FROM post WHERE id = ?`).bind(id).first<PostMeta>();
  if (!row || (row.status !== "published" && row.user_id !== viewerId)) throw new HttpError(404, "Post not found.");
  return row;
}

postRoutes.post("/", async (c) => {
  const user = requireUser(c);
  const { title, subtitle = "", body = "" } = validatePost(await c.req.json().catch(() => null));
  const now = Date.now();
  const row = await c.env.DB.prepare(
    `INSERT INTO post (user_id, title, subtitle, body, reading_minutes, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) RETURNING id`,
  )
    .bind(user.id, title, subtitle, body, readingMinutes(body), now)
    .first<{ id: number }>();
  return c.json({ id: row!.id }, 201);
});

postRoutes.get("/:id", async (c) => {
  const id = postId(c.req.param("id"));
  const user = c.get("user");
  const db = c.env.DB;
  const [[card], full, comments] = await Promise.all([
    posts(db, user?.id, "WHERE p.id = ?2", id),
    db
      .prepare(
        `SELECT p.body, p.user_id, EXISTS (SELECT 1 FROM follow f WHERE f.follower_id = ?2 AND f.followee_id = p.user_id) AS following
         FROM post p WHERE p.id = ?1`,
      )
      .bind(id, user?.id ?? "")
      .first<{ body: string; user_id: string; following: number }>(),
    db
      .prepare(
        `SELECT c.id, c.body, c.created_at, c.user_id, u.name, u.handle, u.image
         FROM comment c JOIN "user" u ON u.id = c.user_id
         WHERE c.post_id = ? ORDER BY c.created_at LIMIT 200`,
      )
      .bind(id)
      .all<{ id: number; body: string; created_at: number; user_id: string; name: string; handle: string | null; image: string | null }>(),
  ]);
  const isOwner = !!full && user?.id === full.user_id;
  if (!card || !full || (card.status !== "published" && !isOwner)) throw new HttpError(404, "Post not found.");
  const detail: PostDetail = {
    ...card,
    body: full.body,
    html: renderMarkdown(full.body),
    isOwner,
    followingAuthor: !!full.following,
    comments: comments.results.map((r): Comment => ({
      id: r.id,
      body: r.body,
      createdAt: r.created_at,
      user: { name: r.name, handle: r.handle, image: r.image },
      canDelete: !!user && (user.id === r.user_id || isOwner),
    })),
  };
  return c.json(detail);
});

postRoutes.patch("/:id", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const v = validatePost(await c.req.json().catch(() => null), true);
  if (v.title === undefined && v.subtitle === undefined && v.body === undefined) throw new HttpError(422, "Nothing to update.");
  await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(
    `UPDATE post SET title = coalesce(?2, title), subtitle = coalesce(?3, subtitle), body = coalesce(?4, body),
       reading_minutes = coalesce(?5, reading_minutes), updated_at = ?6 WHERE id = ?1`,
  )
    .bind(id, v.title ?? null, v.subtitle ?? null, v.body ?? null, v.body === undefined ? null : readingMinutes(v.body), Date.now())
    .run();
  return c.json({ ok: true });
});

postRoutes.delete("/:id", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const row = await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`DELETE FROM post WHERE id = ?`).bind(id).run();
  if (row.cover_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.cover_key));
  return c.json({ ok: true });
});

/* ---------- Publishing ---------- */

postRoutes.post("/:id/publish", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const { at } = ((await c.req.json().catch(() => ({}))) ?? {}) as { at?: unknown };
  const now = Date.now();
  if (at != null && (typeof at !== "number" || !Number.isFinite(at))) throw new HttpError(422, "Pick a valid date and time.");
  const scheduled = typeof at === "number" && at > now + 60_000;
  if (scheduled && at > now + 365 * 86_400_000) throw new HttpError(422, "Schedule within the next year.");
  await ownPost(c.env.DB, id, user.id);
  const status = scheduled ? "scheduled" : "published";
  // Re-publishing an already public post keeps its original date.
  await c.env.DB.prepare(
    `UPDATE post SET status = ?2, published_at = CASE WHEN ?2 = 'published' AND status = 'published' THEN published_at ELSE ?3 END, updated_at = ?4 WHERE id = ?1`,
  )
    .bind(id, status, scheduled ? at : now, now)
    .run();
  const out = await c.env.DB.prepare(`SELECT status, published_at FROM post WHERE id = ?`).bind(id).first<{ status: string; published_at: number }>();
  return c.json({ status: out!.status, publishedAt: out!.published_at });
});

postRoutes.post("/:id/unpublish", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`UPDATE post SET status = 'draft', published_at = NULL, updated_at = ? WHERE id = ?`).bind(Date.now(), id).run();
  return c.json({ status: "draft", publishedAt: null });
});

/* ---------- Cover image (R2) ---------- */

postRoutes.put("/:id/cover", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const { bytes, type } = await readImage(c);
  const row = await ownPost(c.env.DB, id, user.id);
  const ver = Date.now().toString(36);
  const key = `posts/${id}/${ver}`;
  await c.env.BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  await c.env.DB.prepare(`UPDATE post SET cover_key = ?, updated_at = ? WHERE id = ?`).bind(key, Date.now(), id).run();
  if (row.cover_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.cover_key));
  return c.json({ cover: `/api/posts/${id}/cover/${ver}` });
});

postRoutes.delete("/:id/cover", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const row = await ownPost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`UPDATE post SET cover_key = NULL WHERE id = ?`).bind(id).run();
  if (row.cover_key) c.executionCtx.waitUntil(c.env.BUCKET.delete(row.cover_key));
  return c.json({ cover: null });
});

postRoutes.get("/:id/cover/:ver", async (c) => {
  const obj = await c.env.BUCKET.get(`posts/${postId(c.req.param("id"))}/${c.req.param("ver")}`);
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: { "content-type": obj.httpMetadata?.contentType ?? "image/webp", "cache-control": "public, max-age=31536000, immutable" },
  });
});

/* ---------- Likes ---------- */

postRoutes.put("/:id/like", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  await visiblePost(c.env.DB, id, user.id);
  await c.env.DB.prepare(`INSERT OR IGNORE INTO post_like (user_id, post_id, created_at) VALUES (?, ?, ?)`).bind(user.id, id, Date.now()).run();
  return c.json({ ok: true, liked: true });
});

postRoutes.delete("/:id/like", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  await c.env.DB.prepare(`DELETE FROM post_like WHERE user_id = ? AND post_id = ?`).bind(user.id, id).run();
  return c.json({ ok: true, liked: false });
});

/* ---------- Comments ---------- */

postRoutes.post("/:id/comments", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const body = validateComment(await c.req.json().catch(() => null));
  await visiblePost(c.env.DB, id, user.id);
  const now = Date.now();
  const row = await c.env.DB.prepare(`INSERT INTO comment (post_id, user_id, body, created_at) VALUES (?, ?, ?, ?) RETURNING id`)
    .bind(id, user.id, body, now)
    .first<{ id: number }>();
  const comment: Comment = { id: row!.id, body, createdAt: now, user: { name: user.name, handle: user.handle, image: user.image }, canDelete: true };
  return c.json(comment, 201);
});

postRoutes.delete("/:id/comments/:cid", async (c) => {
  const user = requireUser(c);
  const id = postId(c.req.param("id"));
  const cid = postId(c.req.param("cid"));
  const row = await c.env.DB.prepare(`SELECT c.user_id, p.user_id AS author FROM comment c JOIN post p ON p.id = c.post_id WHERE c.id = ? AND c.post_id = ?`)
    .bind(cid, id)
    .first<{ user_id: string; author: string }>();
  if (!row) throw new HttpError(404, "Comment not found.");
  if (row.user_id !== user.id && row.author !== user.id) throw new HttpError(403, "You can only delete your own comments.");
  await c.env.DB.prepare(`DELETE FROM comment WHERE id = ?`).bind(cid).run();
  return c.json({ ok: true });
});
