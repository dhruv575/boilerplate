import { Hono } from "hono";

import type { ArticleCard, DiscoverData, FriendState, RecentNote, SearchResults } from "../../shared/types";
import { articles, type PubRow, toPub } from "../db";
import type { AppEnv } from "../env";
import { FRIEND_IDS } from "./friends";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export const discoverRoutes = new Hono<AppEnv>();

const PUB_WITH_RATINGS = `
  SELECT p.id, p.slug, p.name, p.category, p.image, p.rating_count
  FROM publication p`;

discoverRoutes.get("/discover", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const since = Date.now() - WEEK;

  const counts = await db
    .prepare(
      `SELECT (SELECT n FROM counter WHERE name = 'publications') AS pubs, (SELECT n FROM counter WHERE name = 'articles') AS arts,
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
    // oxlint-disable-next-line stxcks/no-unbounded-count -- publication is ~1k rows, grouped once per Discover; inside its 5k budget (docs/audit/queries.md).
    .prepare(`SELECT category AS name, count(*) AS count FROM publication GROUP BY category ORDER BY count DESC`)
    .all<{ name: string; count: number }>();

  const { results: sugg } = await db
    .prepare(
      `${PUB_WITH_RATINGS}
       WHERE p.id NOT IN (SELECT publication_id FROM follow WHERE user_id = ?1)
       ORDER BY p.rating_count DESC, p.name LIMIT 3`,
    )
    .bind(user?.id ?? "")
    .all<PubRow & { rating_count: number }>();

  const front = await frontPage(db, user?.id, top, cats);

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
    ...front,
  };
  return c.json(data);
});

discoverRoutes.get("/categories/:name", async (c) => {
  const name = c.req.param("name");
  const user = c.get("user");
  const [posts, pubs] = await Promise.all([
    articles(c.env.DB, user?.id, `WHERE a.category = ?2 ORDER BY a.published_at DESC LIMIT 40`, name),
    c.env.DB.prepare(`${PUB_WITH_RATINGS} WHERE p.category = ?1 ORDER BY p.rating_count DESC, p.name LIMIT 60`)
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
  if (!fts) return c.json({ q, articles: [], publications: [], people: [] } satisfies SearchResults);
  const db = c.env.DB;
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const [arts, pubs, people] = await Promise.all([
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
      .bind(like)
      .all<PubRow & { rating_count: number }>(),
    // Readers by name or handle (LIKE over the user table: small; FTS if it grows, see optimizing-queries Q17).
    db
      .prepare(
        `SELECT u.id, u.name, u.handle, u.image,
                (SELECT CASE WHEN f.status = 'accepted' THEN 'friends' WHEN f.requester = ?2 THEN 'outgoing' ELSE 'incoming' END
                   FROM friendship f WHERE f.user_lo = min(u.id, ?2) AND f.user_hi = max(u.id, ?2)) AS rel
         FROM "user" u WHERE u.handle IS NOT NULL AND (u.name LIKE ?1 OR u.handle LIKE ?1)
         ORDER BY u.name LIMIT 6`,
      )
      .bind(like, user?.id ?? "")
      .all<{ id: string; name: string; handle: string; image: string | null; rel: string | null }>(),
  ]);
  const data: SearchResults = {
    q,
    articles: arts,
    publications: pubs.results.map((r) => ({ ...toPub(r), ratingCount: r.rating_count })),
    people: people.results.map((p) => ({
      name: p.name,
      handle: p.handle,
      image: p.image,
      friend: (user?.id === p.id ? "self" : ((p.rel as FriendState | null) ?? "none")) as FriendState,
    })),
  };
  return c.json(data);
});

const DAY = 24 * 60 * 60 * 1000;
/** Most-followed publications first, then most-rated: the "popular" fallback order. */
const POPULAR_PUBS = `SELECT p.id FROM publication p
  ORDER BY p.follower_count DESC, p.rating_count DESC, p.id
  LIMIT 40`;

/**
 * Front-page sections (lead, trending, topic shelves, because-you-read, notes, activity,
 * category tiles). Real data only: with no ratings yet, trending and the lead fall back
 * to the newest covered posts from the most popular publications, labelled as such.
 */
export async function frontPage(db: D1Database, userId: string | undefined, top: ArticleCard[], cats: { name: string; count: number }[]) {
  const uid = userId ?? "";
  const [rated, fresh, activity, notesRows, tileRows, seed, followCats, onboarding, friendRows] = await Promise.all([
    articles(
      db,
      userId,
      `JOIN (SELECT article_id, count(*) AS n, avg(stars) AS w, max(created_at) AS last FROM rating
             WHERE created_at >= ?2 GROUP BY article_id) t ON t.article_id = a.id
       ORDER BY t.n DESC, t.w DESC, t.last DESC LIMIT 9`,
      Date.now() - 30 * DAY,
    ),
    articles(
      db,
      userId,
      `WHERE a.publication_id IN (${POPULAR_PUBS}) AND a.cover_url IS NOT NULL
       ORDER BY a.published_at DESC LIMIT 12`,
    ),
    db
      .prepare(
        // oxlint-disable-next-line stxcks/no-unbounded-count -- activity strip; rating is small today. Move to counter rows past ~50k ratings (docs/audit/queries.md follow-ups).
        `SELECT count(*) AS ratings, sum(note IS NOT NULL AND note != '') AS notes,
                count(DISTINCT user_id) AS readers, sum(created_at >= ?1) AS today FROM rating`,
      )
      .bind(Date.now() - DAY)
      .first<{ ratings: number; notes: number | null; readers: number; today: number | null }>(),
    db
      .prepare(
        `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image, a.id AS aid, a.title, p.name AS pub
         FROM rating r JOIN "user" u ON u.id = r.user_id JOIN article a ON a.id = r.article_id
         JOIN publication p ON p.id = a.publication_id
         WHERE r.note IS NOT NULL AND r.note != '' ORDER BY r.created_at DESC LIMIT 10`,
      )
      .all<{
        stars: number;
        note: string;
        created_at: number;
        name: string;
        handle: string | null;
        image: string | null;
        aid: number;
        title: string;
        pub: string;
      }>(),
    db
      .prepare(
        // Newest covered post per category: one short index walk each (article_category_date_idx).
        `SELECT c.value AS name, (SELECT a.id FROM article a WHERE a.category = c.value AND a.cover_url IS NOT NULL
                                  ORDER BY a.published_at DESC LIMIT 1) AS aid
         FROM json_each(?1) c`,
      )
      .bind(JSON.stringify(cats.map((c) => c.name)))
      .all<{ name: string; aid: number }>(),
    uid
      ? db
          .prepare(
            `SELECT a.id, a.title, a.publication_id AS pid, p.category FROM rating r JOIN article a ON a.id = r.article_id
             JOIN publication p ON p.id = a.publication_id
             WHERE r.user_id = ?1 AND r.stars >= 4 ORDER BY r.created_at DESC LIMIT 1`,
          )
          .bind(uid)
          .first<{ id: number; title: string; pid: number; category: string }>()
      : null,
    uid
      ? db
          .prepare(
            `SELECT p.category AS name, count(*) AS n FROM follow f JOIN publication p ON p.id = f.publication_id
             WHERE f.user_id = ?1 GROUP BY p.category ORDER BY n DESC LIMIT 3`,
          )
          .bind(uid)
          .all<{ name: string }>()
      : null,
    uid ? db.prepare(`SELECT onboarding FROM "user" WHERE id = ?1`).bind(uid).first<{ onboarding: string | null }>() : null,
    uid
      ? db
          .prepare(
            `SELECT r.stars, r.note, r.created_at, u.name, u.handle, u.image, a.id AS aid, a.title, a.cover_url, p.name AS pub
             FROM rating r JOIN "user" u ON u.id = r.user_id JOIN article a ON a.id = r.article_id
             JOIN publication p ON p.id = a.publication_id
             WHERE r.user_id IN (${FRIEND_IDS(1)}) ORDER BY r.created_at DESC LIMIT 10`,
          )
          .bind(uid)
          .all<{
            stars: number;
            note: string | null;
            created_at: number;
            name: string;
            handle: string | null;
            image: string | null;
            aid: number;
            title: string;
            cover_url: string | null;
            pub: string;
          }>()
      : null,
  ]);

  const trendingRated = rated.length >= 3;
  const pool = trendingRated ? rated : [...top.filter((a) => a.ratingCount > 0), ...fresh];
  const seen = new Set<number>();
  const ranked = pool.filter((a) => !seen.has(a.id) && seen.add(a.id));
  // Lead: the top story that has a real cover.
  const lead = ranked.find((a) => a.cover) ?? ranked[0] ?? null;
  const trending = ranked.filter((a) => a.id !== lead?.id).slice(0, 6);

  // Topic shelves: categories of what you follow, else your onboarding topics, else the largest.
  let reason: "follows" | "topics" | "popular" = "popular";
  let topics = (followCats?.results ?? []).map((r) => r.name);
  if (topics.length) reason = "follows";
  else {
    try {
      const ob = onboarding?.onboarding ? (JSON.parse(onboarding.onboarding) as { categories?: string[] }) : null;
      if (ob?.categories?.length) {
        topics = ob.categories.slice(0, 3);
        reason = "topics";
      }
    } catch {
      /* malformed onboarding JSON: fall through */
    }
  }
  if (!topics.length) topics = cats.slice(0, 3).map((c) => c.name);
  const shelves = (
    await Promise.all(
      topics.slice(0, 3).map(async (name) => ({
        name,
        reason,
        articles: await articles(db, userId, `WHERE a.category = ?2 ORDER BY a.published_at DESC LIMIT 10`, name),
      })),
    )
  ).filter((s) => s.articles.length > 0);

  const because = seed
    ? {
        seed: { id: seed.id, title: seed.title },
        articles: await articles(
          db,
          userId,
          `WHERE a.category = ?3 AND a.published_at >= ?5 AND a.id != ?4 AND mr.stars IS NULL
           ORDER BY a.publication_id = ?2 DESC, a.rating_count > 0 DESC, avg DESC, a.published_at DESC LIMIT 6`,
          seed.pid,
          seed.category,
          seed.id,
          Date.now() - 60 * DAY,
        ),
      }
    : null;

  const notes: RecentNote[] = notesRows.results.map((r) => ({
    stars: r.stars,
    note: r.note,
    createdAt: r.created_at,
    user: { name: r.name, handle: r.handle, image: r.image },
    article: { id: r.aid, title: r.title, publication: r.pub },
  }));
  const tileCover = new Map(tileRows.results.map((r) => [r.name, `/api/img/${r.aid}`]));

  return {
    lead,
    trending,
    trendingRated,
    shelves,
    because: because?.articles.length ? because : null,
    notes,
    friends: (friendRows?.results ?? []).map((r) => ({
      stars: r.stars,
      note: r.note,
      createdAt: r.created_at,
      user: { name: r.name, handle: r.handle, image: r.image },
      article: { id: r.aid, title: r.title, publication: r.pub, cover: r.cover_url ? `/api/img/${r.aid}` : null },
    })),
    activity: {
      ratings: activity?.ratings ?? 0,
      notes: activity?.notes ?? 0,
      readers: activity?.readers ?? 0,
      ratingsToday: activity?.today ?? 0,
    },
    categoryTiles: cats.map((c) => ({ ...c, cover: tileCover.get(c.name) ?? null })),
  };
}
