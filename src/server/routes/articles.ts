import { Hono } from "hono";
import type { ArticleDetail, ReaderNote, ShelfStatus } from "../../shared/types";
import { SHELF_STATUSES } from "../../shared/types";
import { articles } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { FRIEND_IDS } from "./friends";

export const articleRoutes = new Hono<AppEnv>();

function articleId(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, "Article not found.");
  return id;
}

articleRoutes.get("/:id", async (c) => {
  const id = articleId(c.req.param("id"));
  const user = c.get("user");
  const db = c.env.DB;
  const [card] = await articles(db, user?.id, "WHERE a.id = ?2", id);
  if (!card) throw new HttpError(404, "Article not found.");

  const [dist, notes, mine, friendRows] = await Promise.all([
    db.prepare(`SELECT stars, count(*) AS n FROM rating WHERE article_id = ? GROUP BY stars`).bind(id).all<{ stars: number; n: number }>(),
    db
      .prepare(
        `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image
         FROM rating r JOIN "user" u ON u.id = r.user_id
         WHERE r.article_id = ? AND r.note IS NOT NULL AND r.note != ''
         ORDER BY r.created_at DESC LIMIT 20`,
      )
      .bind(id)
      .all<{ stars: number; note: string; created_at: number; name: string; handle: string | null; image: string | null }>(),
    user ? db.prepare(`SELECT note FROM rating WHERE article_id = ? AND user_id = ?`).bind(id, user.id).first<{ note: string | null }>() : null,
    user
      ? db
          .prepare(
            `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image FROM rating r JOIN "user" u ON u.id = r.user_id
             WHERE r.article_id = ?2 AND r.user_id IN (${FRIEND_IDS(1)}) ORDER BY r.created_at DESC LIMIT 12`,
          )
          .bind(user.id, id)
          .all<{ stars: number; note: string | null; created_at: number; name: string; handle: string | null; image: string | null }>()
      : null,
  ]);

  const distribution: ArticleDetail["distribution"] = [0, 0, 0, 0, 0];
  for (const r of dist.results) distribution[r.stars - 1] = r.n;
  const detail: ArticleDetail = {
    ...card,
    distribution,
    notes: notes.results.map(
      (n): ReaderNote => ({
        stars: n.stars,
        note: n.note,
        createdAt: n.created_at,
        user: { name: n.name, handle: n.handle, image: n.image },
      }),
    ),
    myNote: mine?.note ?? null,
    friendRatings: (friendRows?.results ?? []).map((r) => ({
      stars: r.stars,
      note: r.note,
      createdAt: r.created_at,
      user: { name: r.name, handle: r.handle, image: r.image },
    })),
  };
  return c.json(detail);
});

export function validateRating(body: unknown): { stars: number; note: string | null } {
  const b = (body ?? {}) as { stars?: unknown; note?: unknown };
  const stars = b.stars;
  if (typeof stars !== "number" || !Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new HttpError(422, "Stars must be a whole number from 1 to 5.");
  }
  let note: string | null = null;
  if (b.note != null) {
    if (typeof b.note !== "string") throw new HttpError(422, "Note must be text.");
    note = b.note.trim().replace(/\s+/g, " ") || null;
    if (note && note.length > 280) throw new HttpError(422, "Keep notes to 280 characters.");
  }
  return { stars, note };
}

async function ensureArticle(db: D1Database, id: number) {
  const hit = await db.prepare(`SELECT 1 FROM article WHERE id = ?`).bind(id).first();
  if (!hit) throw new HttpError(404, "Article not found.");
}

articleRoutes.put("/:id/rating", async (c) => {
  const user = requireUser(c);
  const id = articleId(c.req.param("id"));
  const { stars, note } = validateRating(await c.req.json().catch(() => null));
  await ensureArticle(c.env.DB, id);
  const now = Date.now();
  // Rating something means you read it: it moves from Want (or nowhere) to Read.
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO rating (user_id, article_id, stars, note, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT (user_id, article_id) DO UPDATE SET stars = excluded.stars, note = excluded.note, updated_at = excluded.updated_at`,
    ).bind(user.id, id, stars, note, now),
    c.env.DB.prepare(
      `INSERT INTO shelf (user_id, article_id, status, updated_at) VALUES (?1, ?2, 'read', ?3)
       ON CONFLICT (user_id, article_id) DO UPDATE SET status = 'read', updated_at = excluded.updated_at WHERE shelf.status = 'want'`,
    ).bind(user.id, id, now),
  ]);
  return c.json({ ok: true, stars, note });
});

articleRoutes.delete("/:id/rating", async (c) => {
  const user = requireUser(c);
  const id = articleId(c.req.param("id"));
  await c.env.DB.prepare(`DELETE FROM rating WHERE user_id = ? AND article_id = ?`).bind(user.id, id).run();
  return c.json({ ok: true });
});

articleRoutes.put("/:id/shelf", async (c) => {
  const user = requireUser(c);
  const id = articleId(c.req.param("id"));
  const body = (await c.req.json().catch(() => null)) as { status?: unknown } | null;
  const status = body?.status ?? null;
  if (status !== null && !SHELF_STATUSES.includes(status as ShelfStatus)) {
    throw new HttpError(422, "Status must be want, read, shelved or null.");
  }
  await ensureArticle(c.env.DB, id);
  if (status === null) {
    await c.env.DB.prepare(`DELETE FROM shelf WHERE user_id = ? AND article_id = ?`).bind(user.id, id).run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO shelf (user_id, article_id, status, updated_at, saved_at) VALUES (?1, ?2, ?3, ?4, CASE WHEN ?3 = 'want' THEN ?4 END)
       ON CONFLICT (user_id, article_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at,
         saved_at = coalesce(shelf.saved_at, excluded.saved_at)`,
    )
      .bind(user.id, id, status, Date.now())
      .run();
  }
  return c.json({ ok: true, status });
});

/** Save for later: a bookmark independent of the reading status (rating marks Read; saved stays). */
articleRoutes.put("/:id/saved", async (c) => {
  const user = requireUser(c);
  const id = articleId(c.req.param("id"));
  const body = (await c.req.json().catch(() => null)) as { saved?: unknown } | null;
  if (typeof body?.saved !== "boolean") throw new HttpError(422, "Saved must be true or false.");
  await ensureArticle(c.env.DB, id);
  const db = c.env.DB;
  if (body.saved) {
    await db
      .prepare(
        `INSERT INTO shelf (user_id, article_id, status, updated_at, saved_at) VALUES (?1, ?2, 'want', ?3, ?3)
         ON CONFLICT (user_id, article_id) DO UPDATE SET saved_at = coalesce(shelf.saved_at, excluded.saved_at)`,
      )
      .bind(user.id, id, Date.now())
      .run();
  } else {
    // Saved-only rows go away; a Read or Shelved row keeps its status and just loses the bookmark.
    await db.batch([
      db.prepare(`DELETE FROM shelf WHERE user_id = ?1 AND article_id = ?2 AND status = 'want'`).bind(user.id, id),
      db.prepare(`UPDATE shelf SET saved_at = NULL WHERE user_id = ?1 AND article_id = ?2`).bind(user.id, id),
    ]);
  }
  return c.json({ ok: true, saved: body.saved });
});
