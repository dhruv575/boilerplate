/*
 *   GET    /api/users/:handle            ProfileData
 *   GET    /api/users/:handle/followers  { people: PersonCard[] }
 *   GET    /api/users/:handle/following  { people: PersonCard[] }
 *   PUT    /api/users/:handle/follow
 *   DELETE /api/users/:handle/follow
 *   GET    /api/me/posts                 MyPosts: the viewer's drafts, scheduled and published posts
 */
import { Hono } from "hono";

import type { MeProfile, MyPosts, PersonCard, ProfileData } from "../../shared/types";
import { posts, PUBLISHED } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { PERSON_SELECT, type PersonRow, toPerson } from "./feed";

export const peopleRoutes = new Hono<AppEnv>();

/** Rows per profile section. */
const PROFILE_POSTS = 50;

async function byHandle(db: D1Database, handle: string) {
  const u = await db
    .prepare(`SELECT id, name, handle, image, bio, createdAt FROM "user" WHERE handle = ?`)
    .bind(handle.toLowerCase())
    .first<{ id: string; name: string; handle: string; image: string | null; bio: string | null; createdAt: string | number }>();
  if (!u) throw new HttpError(404, "Person not found.");
  return u;
}

export async function profileCounts(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `SELECT (SELECT count(*) FROM post WHERE user_id = ?1 AND status = 'published') AS posts,
              (SELECT count(*) FROM follow WHERE followee_id = ?1) AS followers,
              (SELECT count(*) FROM follow WHERE follower_id = ?1) AS following,
              (SELECT count(*) FROM post WHERE user_id = ?1 AND status != 'published') AS drafts`,
    )
    .bind(userId)
    .first<MeProfile["counts"]>();
  return row ?? { posts: 0, drafts: 0, followers: 0, following: 0 };
}

peopleRoutes.get("/users/:handle", async (c) => {
  const viewer = c.get("user");
  const db = c.env.DB;
  const u = await byHandle(db, c.req.param("handle"));
  const [counts, list, follows] = await Promise.all([
    profileCounts(db, u.id),
    posts(db, viewer?.id, `WHERE p.user_id = ?2 AND ${PUBLISHED} ORDER BY p.published_at DESC LIMIT ?3`, u.id, PROFILE_POSTS),
    viewer ? db.prepare(`SELECT 1 FROM follow WHERE follower_id = ? AND followee_id = ?`).bind(viewer.id, u.id).first() : null,
  ]);
  const data: ProfileData = {
    user: { name: u.name, handle: u.handle, image: u.image, bio: u.bio, joinedAt: new Date(u.createdAt).getTime() },
    counts: { posts: counts.posts, followers: counts.followers, following: counts.following },
    isOwner: viewer?.id === u.id,
    following: !!follows,
    posts: list,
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

peopleRoutes.get("/me/posts", async (c) => {
  const viewer = requireUser(c);
  const all = await posts(c.env.DB, viewer.id, `WHERE p.user_id = ?1 ORDER BY coalesce(p.published_at, p.updated_at) DESC LIMIT 200`);
  const mine: MyPosts = {
    drafts: all.filter((p) => p.status === "draft").sort((a, b) => b.updatedAt - a.updatedAt),
    scheduled: all.filter((p) => p.status === "scheduled").sort((a, b) => (a.publishedAt ?? 0) - (b.publishedAt ?? 0)),
    published: all.filter((p) => p.status === "published"),
  };
  return c.json(mine);
});
