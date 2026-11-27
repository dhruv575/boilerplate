import { Hono } from "hono";
import type { DiscoverData, SearchResults } from "../../shared/types";
import { articles, type PubRow, toPub } from "../db";
import type { AppEnv } from "../env";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export const discoverRoutes = new Hono<AppEnv>();

const PUB_WITH_RATINGS = `
  SELECT p.id, p.slug, p.name, p.category, p.image,
         (SELECT count(*) FROM rating r JOIN article a ON a.id = r.article_id WHERE a.publication_id = p.id) AS rating_count
  FROM publication p`;

discoverRoutes.get("/discover", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const since = Date.now() - WEEK;

  const counts = await db
    .prepare(
      `SELECT (SELECT count(*) FROM publication) AS pubs, (SELECT count(*) FROM article) AS arts,
              (SELECT count(*) FROM follow WHERE user_id = ?1) AS following,
              (SELECT count(*) FROM article a JOIN follow f ON f.publication_id = a.publication_id
                 WHERE f.user_id = ?1 AND a.published_at >= ?2) AS fresh`,
    )
    .bind(user?.id ?? "", since)
    .first<{ pubs: number; arts: number; following: number; fresh: number }>();

  // Top rated this week: ratings given in the last 7 days, then all-time, then newest.
  const top = await articles(
    db,
    user?.id,
    `JOIN (SELECT article_id, avg(stars) AS w, count(*) AS n FROM rating WHERE created_at >= ?2 GROUP BY article_id) t
       ON t.article_id = a.id
     ORDER BY t.w DESC, t.n DESC LIMIT 5`,
    since,
  );
  const fill = (more: typeof top) => {
    for (const a of more) if (top.length < 5 && !top.some((t) => t.id === a.id)) top.push(a);
  };
  if (top.length < 5) {
    fill(
      await articles(
        db,
        user?.id,
        `WHERE a.id IN (SELECT article_id FROM rating GROUP BY article_id ORDER BY avg(stars) DESC, count(*) DESC LIMIT 20)
         ORDER BY avg DESC, rating_count DESC LIMIT 10`,
      ),
    );
  }
  if (top.length < 5) fill(await articles(db, user?.id, `ORDER BY a.published_at DESC LIMIT 10`));

  const following = counts?.following ?? 0;
  const fromFollows = following
    ? await articles(
        db,
        user?.id,
        `WHERE a.publication_id IN (SELECT publication_id FROM follow WHERE user_id = ?1)
         ORDER BY a.published_at DESC LIMIT 8`,
      )
    : await articles(db, user?.id, `ORDER BY a.published_at DESC LIMIT 8`);

  const { results: cats } = await db
    .prepare(`SELECT category AS name, count(*) AS count FROM publication GROUP BY category ORDER BY count DESC`)
    .all<{ name: string; count: number }>();

  const { results: sugg } = await db
    .prepare(
      `${PUB_WITH_RATINGS}
       WHERE p.id NOT IN (SELECT publication_id FROM follow WHERE user_id = ?1)
       ORDER BY rating_count DESC, p.name LIMIT 3`,
    )
    .bind(user?.id ?? "")
    .all<PubRow & { rating_count: number }>();

  const data: DiscoverData = {
    user,
    stats: {
      publications: counts?.pubs ?? 0,
      articles: counts?.arts ?? 0,
      following,
      newFromFollows: counts?.fresh ?? 0,
    },
    top,
    fromFollows,
    followsMode: following ? "follows" : "latest",
    categories: cats,
    suggestions: sugg.map((r) => ({ ...toPub(r), ratingCount: r.rating_count })),
  };
  return c.json(data);
});

discoverRoutes.get("/categories/:name", async (c) => {
  const name = c.req.param("name");
  const user = c.get("user");
  const [posts, pubs] = await Promise.all([
    articles(c.env.DB, user?.id, `WHERE p.category = ?2 ORDER BY a.published_at DESC LIMIT 40`, name),
    c.env.DB.prepare(`${PUB_WITH_RATINGS} WHERE p.category = ?1 ORDER BY rating_count DESC, p.name LIMIT 60`)
      .bind(name)
      .all<PubRow & { rating_count: number }>(),
  ]);
  return c.json({
    name,
    articles: posts,
    publications: pubs.results.map((r) => ({ ...toPub(r), ratingCount: r.rating_count })),
  });
});

/** Free text -> safe FTS5 prefix query: `boring infra` -> `"boring"* "infra"*` */
export function toFtsQuery(q: string): string | null {
  const terms = q
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  return terms.length ? terms.map((t) => `"${t}"*`).join(" ") : null;
}

discoverRoutes.get("/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const user = c.get("user");
  const fts = toFtsQuery(q);
  if (!fts) return c.json({ q, articles: [], publications: [] } satisfies SearchResults);
  const db = c.env.DB;
  const [arts, pubs] = await Promise.all([
    articles(
      db,
      user?.id,
      `JOIN (SELECT rowid AS rid, bm25(article_fts, 10.0, 4.0, 6.0, 6.0) AS score
             FROM article_fts WHERE article_fts MATCH ?2 ORDER BY score LIMIT 40) m
         ON m.rid = a.id
       ORDER BY m.score`,
      fts,
    ),
    db
      .prepare(`${PUB_WITH_RATINGS} WHERE p.name LIKE ?1 OR p.author LIKE ?1 OR p.slug LIKE ?1 ORDER BY p.name LIMIT 6`)
      .bind(`%${q.replace(/[%_]/g, "")}%`)
      .all<PubRow & { rating_count: number }>(),
  ]);
  const data: SearchResults = {
    q,
    articles: arts,
    publications: pubs.results.map((r) => ({ ...toPub(r), ratingCount: r.rating_count })),
  };
  return c.json(data);
});
