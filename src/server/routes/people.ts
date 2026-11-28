import { Hono } from "hono";

import type { ProfileData, RatedCard, ShelfStatus, ShelvesData, UserRatings } from "../../shared/types";
import { SHELF_STATUSES } from "../../shared/types";
import { articles, shelfCounts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { friendCount, friendState } from "./friends";

export const peopleRoutes = new Hono<AppEnv>();

/** Rows per profile section (ratings: the rest are one tap away on /u/:handle/ratings). */
const PROFILE_RECENT = 6;

/** A reader's latest ratings as article cards with their stars and note (newest first). */
async function ratedBy(db: D1Database, viewerId: string | undefined, userId: string, limit: number): Promise<RatedCard[]> {
  const [cards, theirs] = await Promise.all([
    articles(db, viewerId, `JOIN rating ur ON ur.article_id = a.id AND ur.user_id = ?2 ORDER BY ur.updated_at DESC LIMIT ?3`, userId, limit),
    db
      .prepare(`SELECT article_id, stars, note, updated_at FROM rating WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`)
      .bind(userId, limit)
      .all<{ article_id: number; stars: number; note: string | null; updated_at: number }>(),
  ]);
  const by = new Map(theirs.results.map((r) => [r.article_id, r]));
  return cards.flatMap((a) => {
    const r = by.get(a.id);
    return r ? [{ ...a, theirStars: r.stars, theirNote: r.note || null, ratedAt: r.updated_at }] : [];
  });
}

peopleRoutes.get("/me/shelves", async (c) => {
  const user = requireUser(c);
  // No ?status: every shelf in one response, so switching tabs in the UI is a local filter
  // (no request, no count flicker). ?status=want|read|shelved returns one shelf.
  const raw = c.req.query("status");
  if (raw && !SHELF_STATUSES.includes(raw as ShelfStatus)) throw new HttpError(422, "Unknown shelf.");
  const [counts, items] = await Promise.all([
    shelfCounts(c.env.DB, user.id),
    raw
      ? raw === "want"
        ? articles(c.env.DB, user.id, `WHERE s.saved_at IS NOT NULL ORDER BY s.saved_at DESC LIMIT 200`)
        : articles(c.env.DB, user.id, `WHERE s.status = ?2 ORDER BY s.updated_at DESC LIMIT 200`, raw)
      : articles(c.env.DB, user.id, `WHERE s.status IS NOT NULL ORDER BY s.updated_at DESC LIMIT 600`),
  ]);
  return c.json({ counts, items } satisfies ShelvesData);
});

peopleRoutes.get("/me/following", async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.slug, p.name, p.category, p.image FROM follow f JOIN publication p ON p.id = f.publication_id
     WHERE f.user_id = ? ORDER BY p.name`,
  )
    .bind(user.id)
    .all();
  return c.json({ publications: results });
});

peopleRoutes.get("/users/:handle", async (c) => {
  const viewer = c.get("user");
  const u = await c.env.DB.prepare(`SELECT id, name, handle, image, bio, createdAt FROM "user" WHERE handle = ?`)
    .bind(c.req.param("handle").toLowerCase())
    .first<{ id: string; name: string; handle: string; image: string | null; bio: string | null; createdAt: string | number }>();
  if (!u) throw new HttpError(404, "Reader not found.");
  const [counts, ratings, recent, want, friends, friend] = await Promise.all([
    shelfCounts(c.env.DB, u.id),
    c.env.DB.prepare(
      `SELECT count(*) AS n, sum(note IS NOT NULL AND note != '') AS notes, (SELECT count(*) FROM follow WHERE user_id = ?1) AS following
       FROM rating WHERE user_id = ?1`,
    )
      .bind(u.id)
      .first<{ n: number; notes: number | null; following: number }>(),
    ratedBy(c.env.DB, viewer?.id, u.id, PROFILE_RECENT),
    articles(
      c.env.DB,
      viewer?.id,
      `JOIN shelf us ON us.article_id = a.id AND us.user_id = ?2 AND us.saved_at IS NOT NULL ORDER BY us.saved_at DESC LIMIT ?3`,
      u.id,
      PROFILE_RECENT,
    ),
    friendCount(c.env.DB, u.id),
    friendState(c.env.DB, viewer?.id, u.id),
  ]);
  const data: ProfileData = {
    user: { name: u.name, handle: u.handle, image: u.image, bio: u.bio, joinedAt: new Date(u.createdAt).getTime() },
    counts: { ...counts, ratings: ratings?.n ?? 0, notes: ratings?.notes ?? 0, following: ratings?.following ?? 0, friends },
    isOwner: viewer?.id === u.id,
    friend,
    recent,
    want,
  };
  return c.json(data);
});

/** A reader's ratings (public, like their Read shelf). Newest first, capped at 100. */
peopleRoutes.get("/users/:handle/ratings", async (c) => {
  const viewer = c.get("user");
  const db = c.env.DB;
  const u = await db
    .prepare(`SELECT id, name, handle FROM "user" WHERE handle = ?`)
    .bind(c.req.param("handle").toLowerCase())
    .first<{ id: string; name: string; handle: string }>();
  if (!u) throw new HttpError(404, "Reader not found.");
  const items = await ratedBy(db, viewer?.id, u.id, 100);
  return c.json({ name: u.name, handle: u.handle, items } satisfies UserRatings);
});
