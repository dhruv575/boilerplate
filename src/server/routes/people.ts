/*
 *   GET    /api/users/:handle            ProfileData
 *   GET    /api/users/:handle/followers  { people: PersonCard[] }
 *   GET    /api/users/:handle/following  { people: PersonCard[] }
 *   PUT    /api/users/:handle/follow
 *   DELETE /api/users/:handle/follow
 */
import { Hono } from "hono";

import type { PersonCard, ProfileData, RatedCard } from "../../shared/types";
import { collections, posts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { PERSON_SELECT, type PersonRow, toPerson } from "./feed";

export const peopleRoutes = new Hono<AppEnv>();

/** Rows per profile section. */
const PROFILE_POSTS = 20;
const PROFILE_RECENT = 6;

async function byHandle(db: D1Database, handle: string) {
  const u = await db
    .prepare(`SELECT id, name, handle, image, bio, createdAt FROM "user" WHERE handle = ?`)
    .bind(handle.toLowerCase())
    .first<{ id: string; name: string; handle: string; image: string | null; bio: string | null; createdAt: string | number }>();
  if (!u) throw new HttpError(404, "Person not found.");
  return u;
}

/** Someone's latest ratings as post cards with their stars and note (newest first). */
async function ratedBy(db: D1Database, viewerId: string | undefined, userId: string, limit: number): Promise<RatedCard[]> {
  const [cards, theirs] = await Promise.all([
    posts(db, viewerId, `JOIN rating ur ON ur.post_id = p.id AND ur.user_id = ?2 ORDER BY ur.updated_at DESC LIMIT ?3`, userId, limit),
    db
      .prepare(`SELECT post_id, stars, note, updated_at FROM rating WHERE user_id = ? ORDER BY updated_at DESC LIMIT ?`)
      .bind(userId, limit)
      .all<{ post_id: number; stars: number; note: string | null; updated_at: number }>(),
  ]);
  const by = new Map(theirs.results.map((r) => [r.post_id, r]));
  return cards.flatMap((p) => {
    const r = by.get(p.id);
    return r ? [{ ...p, theirStars: r.stars, theirNote: r.note || null, ratedAt: r.updated_at }] : [];
  });
}

export async function profileCounts(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `SELECT (SELECT count(*) FROM post WHERE user_id = ?1) AS posts,
              (SELECT count(*) FROM rating WHERE user_id = ?1) AS ratings,
              (SELECT count(*) FROM follow WHERE followee_id = ?1) AS followers,
              (SELECT count(*) FROM follow WHERE follower_id = ?1) AS following,
              (SELECT count(*) FROM collection WHERE user_id = ?1) AS collections`,
    )
    .bind(userId)
    .first<ProfileData["counts"]>();
  return row ?? { posts: 0, ratings: 0, followers: 0, following: 0, collections: 0 };
}

peopleRoutes.get("/users/:handle", async (c) => {
  const viewer = c.get("user");
  const db = c.env.DB;
  const u = await byHandle(db, c.req.param("handle"));
  const [counts, list, cols, recent, follows] = await Promise.all([
    profileCounts(db, u.id),
    posts(db, viewer?.id, `WHERE p.user_id = ?2 ORDER BY p.created_at DESC LIMIT ?3`, u.id, PROFILE_POSTS),
    collections(db, `WHERE c.user_id = ?1 ORDER BY c.updated_at DESC LIMIT 12`, u.id),
    ratedBy(db, viewer?.id, u.id, PROFILE_RECENT),
    viewer ? db.prepare(`SELECT 1 FROM follow WHERE follower_id = ? AND followee_id = ?`).bind(viewer.id, u.id).first() : null,
  ]);
  const data: ProfileData = {
    user: { name: u.name, handle: u.handle, image: u.image, bio: u.bio, joinedAt: new Date(u.createdAt).getTime() },
    counts,
    isOwner: viewer?.id === u.id,
    following: !!follows,
    posts: list,
    collections: cols,
    recent,
  };
  return c.json(data);
});

for (const dir of ["followers", "following"] as const) {
  peopleRoutes.get(`/users/:handle/${dir}`, async (c) => {
    const viewer = c.get("user");
    const u = await byHandle(c.env.DB, c.req.param("handle"));
    const { results } = await c.env.DB.prepare(
      dir === "followers"
        ? `${PERSON_SELECT} JOIN follow x ON x.follower_id = u.id AND x.followee_id = ?2 ORDER BY x.created_at DESC LIMIT 200`
        : `${PERSON_SELECT} JOIN follow x ON x.followee_id = u.id AND x.follower_id = ?2 ORDER BY x.created_at DESC LIMIT 200`,
    )
      .bind(viewer?.id ?? "", u.id)
      .all<PersonRow>();
    return c.json({ people: results.map(toPerson) satisfies PersonCard[] });
  });
}

peopleRoutes.put("/users/:handle/follow", async (c) => {
  const viewer = requireUser(c);
  const u = await byHandle(c.env.DB, c.req.param("handle"));
  if (u.id === viewer.id) throw new HttpError(422, "You can't follow yourself.");
  await c.env.DB.prepare(`INSERT OR IGNORE INTO follow (follower_id, followee_id, created_at) VALUES (?, ?, ?)`).bind(viewer.id, u.id, Date.now()).run();
  return c.json({ ok: true, following: true });
});

peopleRoutes.delete("/users/:handle/follow", async (c) => {
  const viewer = requireUser(c);
  const u = await byHandle(c.env.DB, c.req.param("handle"));
  await c.env.DB.prepare(`DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`).bind(viewer.id, u.id).run();
  return c.json({ ok: true, following: false });
});
