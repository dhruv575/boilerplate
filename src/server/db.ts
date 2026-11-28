import type { ArticleCard, PublicationSummary, ShelfStatus } from "../shared/types";

/**
 * One SELECT shape for every article list so cards look the same everywhere.
 * Bind the viewer's user id (or "") as the first parameter.
 */
export const ARTICLE_SELECT = `
  SELECT a.id, a.title, a.subtitle, a.excerpt, a.url, a.author, a.published_at,
         a.cover_url, a.cover_key,
         p.id AS pub_id, p.slug AS pub_slug, p.name AS pub_name, p.category AS pub_category, p.image AS pub_image,
         -- Denormalized by triggers (migrations/0005_counters.sql): no per-row rating scans.
         CASE WHEN a.rating_count > 0 THEN a.rating_sum * 1.0 / a.rating_count END AS avg,
         a.rating_count AS rating_count,
         s.status AS my_status,
         s.saved_at IS NOT NULL AS my_saved,
         mr.stars AS my_stars
  FROM article a
  JOIN publication p ON p.id = a.publication_id
  LEFT JOIN shelf s ON s.article_id = a.id AND s.user_id = ?1
  LEFT JOIN rating mr ON mr.article_id = a.id AND mr.user_id = ?1
`;

export interface ArticleRow {
  id: number;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  url: string;
  author: string | null;
  published_at: number;
  cover_url: string | null;
  cover_key: string | null;
  pub_id: number;
  pub_slug: string;
  pub_name: string;
  pub_category: string;
  pub_image: string | null;
  avg: number | null;
  rating_count: number;
  my_status: ShelfStatus | null;
  my_saved: number | null;
  my_stars: number | null;
}

export function toCard(r: ArticleRow): ArticleCard {
  return {
    id: r.id,
    title: r.title,
    subtitle: r.subtitle,
    excerpt: r.excerpt,
    url: r.url,
    author: r.author,
    publishedAt: r.published_at,
    cover: r.cover_url ? `/api/img/${r.id}` : null,
    publication: {
      id: r.pub_id,
      slug: r.pub_slug,
      name: r.pub_name,
      category: r.pub_category,
      image: r.pub_image,
    },
    avg: r.avg, // full precision: views round for display; optimistic updates stay exact
    ratingCount: r.rating_count ?? 0,
    myStatus: r.my_status ?? null,
    saved: !!r.my_saved,
    myStars: r.my_stars ?? null,
  };
}

export async function articles(db: D1Database, userId: string | undefined, tail: string, ...params: unknown[]) {
  const { results } = await db
    .prepare(`${ARTICLE_SELECT} ${tail}`)
    .bind(userId ?? "", ...params)
    .all<ArticleRow>();
  return results.map(toCard);
}

export interface PubRow {
  id: number;
  slug: string;
  name: string;
  category: string;
  image: string | null;
}

export const toPub = (r: PubRow): PublicationSummary => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  category: r.category,
  image: r.image,
});

export async function shelfCounts(db: D1Database, userId: string) {
  const { results } = await db
    .prepare(`SELECT status, count(*) AS n, sum(saved_at IS NOT NULL) AS saved FROM shelf WHERE user_id = ? GROUP BY status`)
    .bind(userId)
    .all<{ status: ShelfStatus; n: number; saved: number }>();
  // "want" is the Saved shelf: every saved row, read or not (migrations/0007_saved.sql).
  const counts = { want: 0, read: 0, shelved: 0 };
  for (const r of results) {
    if (r.status !== "want") counts[r.status] = r.n;
    counts.want += r.saved ?? 0;
  }
  return counts;
}
