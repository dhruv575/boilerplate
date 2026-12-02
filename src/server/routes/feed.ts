/*
 *   GET /api/feed       FeedData: trending, latest, from people you follow, recent notes, people to follow
 *   GET /api/search?q=  SearchResults: posts (FTS5) and people
 */
import { Hono } from "hono";

import type { FeedData, PersonCard, RecentNote, SearchResults } from "../../shared/types";
import { posts } from "../db";
import type { AppEnv } from "../env";

export const feedRoutes = new Hono<AppEnv>();

/** People rows with post counts and whether the viewer (?1) follows them. */
export const PERSON_SELECT = `
  SELECT u.name, u.handle, u.image, u.bio,
         (SELECT count(*) FROM post p WHERE p.user_id = u.id) AS posts,
         EXISTS (SELECT 1 FROM follow f WHERE f.follower_id = ?1 AND f.followee_id = u.id) AS following
  FROM "user" u`;
export type PersonRow = { name: string; handle: string; image: string | null; bio: string | null; posts: number; following: number };
export const toPerson = (r: PersonRow): PersonCard => ({ ...r, following: !!r.following });

feedRoutes.get("/feed", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const uid = user?.id ?? "";
  const [counts, trending, latest, following, notes, people] = await Promise.all([
    db
      .prepare(
        `SELECT (SELECT n FROM counter WHERE name = 'posts') AS posts, (SELECT n FROM counter WHERE name = 'people') AS people,
                (SELECT count(*) FROM follow WHERE follower_id = ?1) AS following`,
      )
      .bind(uid)
      .first<{ posts: number; people: number; following: number }>(),
    posts(db, user?.id, `WHERE p.trending > 0 ORDER BY p.trending DESC, p.created_at DESC LIMIT 6`),
    posts(db, user?.id, `ORDER BY p.created_at DESC LIMIT 12`),
    user
      ? posts(db, user.id, `WHERE p.user_id IN (SELECT followee_id FROM follow WHERE follower_id = ?1) ORDER BY p.created_at DESC LIMIT 8`)
      : Promise.resolve([]),
    db
      .prepare(
        `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image, p.id AS post_id, p.title
         FROM rating r JOIN "user" u ON u.id = r.user_id JOIN post p ON p.id = r.post_id
         WHERE r.note IS NOT NULL AND r.note != '' ORDER BY r.created_at DESC LIMIT 6`,
      )
      .all<{ stars: number; note: string; created_at: number; name: string; handle: string | null; image: string | null; post_id: number; title: string }>(),
    db
      .prepare(
        `${PERSON_SELECT}
         WHERE u.handle IS NOT NULL AND u.id != ?1 AND NOT EXISTS (SELECT 1 FROM follow f WHERE f.follower_id = ?1 AND f.followee_id = u.id)
           AND u.id IN (SELECT user_id FROM post ORDER BY created_at DESC LIMIT 50)
         ORDER BY u.name LIMIT 4`,
      )
      .bind(uid)
      .all<PersonRow>(),
  ]);
  const data: FeedData = {
    user,
    stats: { posts: counts?.posts ?? 0, people: counts?.people ?? 0, following: counts?.following ?? 0 },
    // Nothing rated yet (a fresh deploy): trending falls back to the newest posts.
    trending: trending.length ? trending : latest.slice(0, 6),
    latest,
    following,
    notes: notes.results.map((n): RecentNote => ({
      stars: n.stars,
      note: n.note,
      createdAt: n.created_at,
      user: { name: n.name, handle: n.handle, image: n.image },
      post: { id: n.post_id, title: n.title },
    })),
    people: people.results.map(toPerson),
  };
  return c.json(data);
});

/** User text -> a safe FTS5 query: quoted prefix terms, no operators. */
export function toFtsQuery(q: string): string | null {
  const terms = q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  return terms.length ? terms.map((t) => `"${t}"*`).join(" ") : null;
}

feedRoutes.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const user = c.get("user");
  const fts = toFtsQuery(q);
  if (!fts) return c.json({ q, posts: [], people: [] } satisfies SearchResults);
  const db = c.env.DB;
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const [found, people] = await Promise.all([
    posts(
      db,
      user?.id,
      `JOIN (SELECT rowid AS rid, bm25(post_fts, 10.0, 2.0, 6.0) AS score
             FROM post_fts WHERE post_fts MATCH ?2 ORDER BY score LIMIT 40) m
         ON m.rid = p.id
       ORDER BY m.score`,
      fts,
    ),
    // People by name or handle (LIKE over the user table: small; FTS if it grows, see optimizing-queries).
    db
      .prepare(`${PERSON_SELECT} WHERE u.handle IS NOT NULL AND (u.name LIKE ?2 OR u.handle LIKE ?2) ORDER BY u.name LIMIT 6`)
      .bind(user?.id ?? "", like)
      .all<PersonRow>(),
  ]);
  return c.json({ q, posts: found, people: people.results.map(toPerson) } satisfies SearchResults);
});
