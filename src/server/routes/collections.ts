/*
 * Collections: named, public lists of posts.
 *
 *   GET    /api/me/collections?post=:id   MyCollections (hasPost for that post)
 *   POST   /api/collections               { name, postId? }   -> { id }
 *   GET    /api/collections/:id           CollectionDetail
 *   PATCH  /api/collections/:id           { name }            (owner)
 *   DELETE /api/collections/:id                               (owner)
 *   PUT    /api/collections/:id/items/:postId                 (owner)
 *   DELETE /api/collections/:id/items/:postId                 (owner)
 */
import { Hono } from "hono";

import { COLLECTION_NAME_MAX, type CollectionDetail, type MyCollections } from "../../shared/types";
import { clean, collections, posts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";

export const collectionRoutes = new Hono<AppEnv>();
/** A person can keep this many collections; each holds up to ITEMS_MAX posts. */
export const COLLECTIONS_MAX = 100;
export const ITEMS_MAX = 500;

const num = (raw: string | undefined, what: string) => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(404, `${what} not found.`);
  return n;
};

export function validateName(v: unknown) {
  const name = clean(v);
  if (!name) throw new HttpError(422, "Give the collection a name.");
  if (name.length > COLLECTION_NAME_MAX) throw new HttpError(422, `Keep names to ${COLLECTION_NAME_MAX} characters.`);
  return name;
}

async function own(db: D1Database, id: number, userId: string) {
  const row = await db.prepare(`SELECT user_id, item_count FROM collection WHERE id = ?`).bind(id).first<{ user_id: string; item_count: number }>();
  if (!row) throw new HttpError(404, "Collection not found.");
  if (row.user_id !== userId) throw new HttpError(403, "Only the owner can change this collection.");
  return row;
}

async function ensurePost(db: D1Database, id: number) {
  const hit = await db.prepare(`SELECT 1 FROM post WHERE id = ?`).bind(id).first();
  if (!hit) throw new HttpError(404, "Post not found.");
}

collectionRoutes.get("/me/collections", async (c) => {
  const user = requireUser(c);
  const post = Number(c.req.query("post") ?? 0) || 0;
  const [list, holding] = await Promise.all([
    collections(c.env.DB, `WHERE c.user_id = ?1 ORDER BY c.updated_at DESC LIMIT ?2`, user.id, COLLECTIONS_MAX),
    post
      ? c.env.DB.prepare(
          `SELECT ci.collection_id AS id FROM collection_item ci JOIN collection c ON c.id = ci.collection_id WHERE ci.post_id = ? AND c.user_id = ?`,
        )
          .bind(post, user.id)
          .all<{ id: number }>()
      : null,
  ]);
  const has = new Set((holding?.results ?? []).map((r) => r.id));
  return c.json({ collections: list.map((x) => ({ ...x, hasPost: has.has(x.id) })) } satisfies MyCollections);
});

collectionRoutes.post("/collections", async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as { name?: unknown; postId?: unknown } | null;
  const name = validateName(body?.name);
  const db = c.env.DB;
  const postId = typeof body?.postId === "number" ? body.postId : null;
  if (postId) await ensurePost(db, postId);
  const count = await db.prepare(`SELECT count(*) AS n FROM collection WHERE user_id = ?`).bind(user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= COLLECTIONS_MAX) throw new HttpError(422, `You can keep up to ${COLLECTIONS_MAX} collections.`);
  const now = Date.now();
  const row = await db
    .prepare(`INSERT INTO collection (user_id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?3) RETURNING id`)
    .bind(user.id, name, now)
    .first<{ id: number }>();
  if (postId) await db.prepare(`INSERT OR IGNORE INTO collection_item (collection_id, post_id, added_at) VALUES (?, ?, ?)`).bind(row!.id, postId, now).run();
  return c.json({ id: row!.id }, 201);
});

collectionRoutes.get("/collections/:id", async (c) => {
  const id = num(c.req.param("id"), "Collection");
  const viewer = c.get("user");
  const [[summary], owner] = await Promise.all([
    collections(c.env.DB, `WHERE c.id = ?1`, id),
    c.env.DB.prepare(`SELECT user_id FROM collection WHERE id = ?`).bind(id).first<{ user_id: string }>(),
  ]);
  if (!summary || !owner) throw new HttpError(404, "Collection not found.");
  const items = await posts(
    c.env.DB,
    viewer?.id,
    `JOIN collection_item ci ON ci.post_id = p.id AND ci.collection_id = ?2 ORDER BY ci.added_at DESC LIMIT ?3`,
    id,
    ITEMS_MAX,
  );
  return c.json({ ...summary, isOwner: viewer?.id === owner.user_id, items } satisfies CollectionDetail);
});

collectionRoutes.patch("/collections/:id", async (c) => {
  const user = requireUser(c);
  const id = num(c.req.param("id"), "Collection");
  const body = (await c.req.json().catch(() => null)) as { name?: unknown } | null;
  const name = validateName(body?.name);
  await own(c.env.DB, id, user.id);
  await c.env.DB.prepare(`UPDATE collection SET name = ?, updated_at = ? WHERE id = ?`).bind(name, Date.now(), id).run();
  return c.json({ ok: true });
});

collectionRoutes.delete("/collections/:id", async (c) => {
  const user = requireUser(c);
  const id = num(c.req.param("id"), "Collection");
  await own(c.env.DB, id, user.id);
  await c.env.DB.prepare(`DELETE FROM collection WHERE id = ?`).bind(id).run();
  return c.json({ ok: true });
});

collectionRoutes.put("/collections/:id/items/:postId", async (c) => {
  const user = requireUser(c);
  const id = num(c.req.param("id"), "Collection");
  const postId = num(c.req.param("postId"), "Post");
  const row = await own(c.env.DB, id, user.id);
  if (row.item_count >= ITEMS_MAX) throw new HttpError(422, `A collection holds up to ${ITEMS_MAX} posts.`);
  await ensurePost(c.env.DB, postId);
  await c.env.DB.prepare(`INSERT OR IGNORE INTO collection_item (collection_id, post_id, added_at) VALUES (?, ?, ?)`).bind(id, postId, Date.now()).run();
  return c.json({ ok: true, saved: true });
});

collectionRoutes.delete("/collections/:id/items/:postId", async (c) => {
  const user = requireUser(c);
  const id = num(c.req.param("id"), "Collection");
  const postId = num(c.req.param("postId"), "Post");
  await own(c.env.DB, id, user.id);
  await c.env.DB.prepare(`DELETE FROM collection_item WHERE collection_id = ? AND post_id = ?`).bind(id, postId).run();
  return c.json({ ok: true, saved: false });
});
