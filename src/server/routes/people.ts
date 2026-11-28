import { Hono } from "hono";
import type { ProfileData, ShelfStatus, ShelvesData, UserRatings } from "../../shared/types";
import { SHELF_STATUSES } from "../../shared/types";
import { articles, shelfCounts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { friendCount, friendState } from "./friends";

export const peopleRoutes = new Hono<AppEnv>();

peopleRoutes.get("/me/shelves", async (c) => {
  const user = requireUser(c);
  // No ?status: every shelf in one response, so switching tabs in the UI is a local filter
  // (no request, no count flicker). ?status=want|read|shelved returns one shelf.
  const raw = c.req.query("status");
  if (raw && !SHELF_STATUSES.includes(raw as ShelfStatus)) throw new HttpError(422, "Unknown shelf.");
  const [counts, items] = await Promise.all([
    shelfCounts(c.env.DB, user.id),
    raw
      ? articles(c.env.DB, user.id, `WHERE s.status = ?2 ORDER BY s.updated_at DESC LIMIT 200`, raw)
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
  const tail = (status: ShelfStatus) =>
    `JOIN shelf us ON us.article_id = a.id AND us.user_id = ?2 AND us.status = '${status}'
     ORDER BY us.updated_at DESC LIMIT 60`;
  const [counts, ratings, read, want, friends, friend] = await Promise.all([
    shelfCounts(c.env.DB, u.id),
    c.env.DB.prepare(
      `SELECT count(*) AS n, sum(note IS NOT NULL AND note != '') AS notes, (SELECT count(*) FROM follow WHERE user_id = ?1) AS following
       FROM rating WHERE user_id = ?1`,
    )
      .bind(u.id)
      .first<{ n: number; notes: number | null; following: number }>(),
    articles(c.env.DB, viewer?.id, tail("read"), u.id),
    articles(c.env.DB, viewer?.id, tail("want"), u.id),
    friendCount(c.env.DB, u.id),
    friendState(c.env.DB, viewer?.id, u.id),
  ]);
  // Show the profile owner's stars on their public read shelf.
  const { results: theirStars } = await c.env.DB.prepare(`SELECT article_id, stars FROM rating WHERE user_id = ?`)
    .bind(u.id)
    .all<{ article_id: number; stars: number }>();
  const starMap = new Map(theirStars.map((r) => [r.article_id, r.stars]));
  const data: ProfileData = {
    user: { name: u.name, handle: u.handle, image: u.image, bio: u.bio, joinedAt: new Date(u.createdAt).getTime() },
    counts: { ...counts, ratings: ratings?.n ?? 0, notes: ratings?.notes ?? 0, following: ratings?.following ?? 0, friends },
    isOwner: viewer?.id === u.id,
    friend,
    read: read.map((a) => ({ ...a, myStars: starMap.get(a.id) ?? null })),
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
  const [cards, theirs] = await Promise.all([
    articles(db, viewer?.id, `JOIN rating ur ON ur.article_id = a.id AND ur.user_id = ?2 ORDER BY ur.updated_at DESC LIMIT 100`, u.id),
    db
      .prepare(`SELECT article_id, stars, note, updated_at FROM rating WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100`)
      .bind(u.id)
      .all<{ article_id: number; stars: number; note: string | null; updated_at: number }>(),
  ]);
  const by = new Map(theirs.results.map((r) => [r.article_id, r]));
  const items = cards.flatMap((a) => {
    const r = by.get(a.id);
    return r ? [{ ...a, theirStars: r.stars, theirNote: r.note || null, ratedAt: r.updated_at }] : [];
  });
  return c.json({ name: u.name, handle: u.handle, items } satisfies UserRatings);
});
