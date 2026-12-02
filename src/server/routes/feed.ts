/*
 *   GET /api/feed       FeedData: latest posts, new from authors you follow, authors to follow
 *   GET /api/search?q=  SearchResults: published posts (FTS5 over title, subtitle, body) and people
 */
import { Hono } from "hono";

import type { FeedData, PersonCard, SearchResults } from "../../shared/types";
import { posts, PUBLISHED } from "../db";
import type { AppEnv } from "../env";

export const feedRoutes = new Hono<AppEnv>();

/** People rows with published-post counts and whether the viewer (?1) follows them. */
export const PERSON_SELECT = `
  SELECT u.name, u.handle, u.image, u.bio,
         (SELECT count(*) FROM post p WHERE p.user_id = u.id AND ${PUBLISHED}) AS posts,
         EXISTS (SELECT 1 FROM follow f WHERE f.follower_id = ?1 AND f.followee_id = u.id) AS following
  FROM "user" u`;
export type PersonRow = { name: string; handle: string; image: string | null; bio: string | null; posts: number; following: number };
export const toPerson = (r: PersonRow): PersonCard => ({ ...r, following: !!r.following });

feedRoutes.get("/feed", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const uid = user?.id ?? "";
  const [latest, following, people] = await Promise.all([
    posts(db, user?.id, `WHERE ${PUBLISHED} ORDER BY p.published_at DESC LIMIT 20`),
    user
      ? posts(db, user.id, `WHERE ${PUBLISHED} AND p.user_id IN (SELECT followee_id FROM follow WHERE follower_id = ?1) ORDER BY p.published_at DESC LIMIT 10`)
      : Promise.resolve([]),
    db
      .prepare(
        `${PERSON_SELECT}
         WHERE u.handle IS NOT NULL AND u.id != ?1 AND NOT EXISTS (SELECT 1 FROM follow f WHERE f.follower_id = ?1 AND f.followee_id = u.id)
           AND u.id IN (SELECT p.user_id FROM post p WHERE ${PUBLISHED} ORDER BY p.published_at DESC LIMIT 50)
         ORDER BY u.name LIMIT 4`,
      )
      .bind(uid)
      .all<PersonRow>(),
  ]);
  const data: FeedData = { user, latest, following, people: people.results.map(toPerson) };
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
      `JOIN (SELECT rowid AS rid, bm25(post_fts, 10.0, 4.0, 1.0) AS score
             FROM post_fts WHERE post_fts MATCH ?2 ORDER BY score LIMIT 40) m
         ON m.rid = p.id
       WHERE ${PUBLISHED}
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
