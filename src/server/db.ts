import type { Author, CollectionSummary, PostCard } from "../shared/types";

/**
 * One SELECT shape for every list of posts so cards look the same everywhere.
 * Bind the viewer's user id (or "") as the first parameter.
 */
export const POST_SELECT = `
  SELECT p.id, p.title, substr(p.body, 1, 240) AS body_head, p.image_key, p.created_at,
         u.name AS author_name, u.handle AS author_handle, u.image AS author_image,
         -- Denormalized by triggers (migrations/0002_app.sql): no per-row rating scans.
         CASE WHEN p.rating_count > 0 THEN p.rating_sum * 1.0 / p.rating_count END AS avg,
         p.rating_count AS rating_count,
         mr.stars AS my_stars
  FROM post p
  JOIN "user" u ON u.id = p.user_id
  LEFT JOIN rating mr ON mr.post_id = p.id AND mr.user_id = ?1
`;

export interface PostRow {
  id: number;
  title: string;
  body_head: string;
  image_key: string | null;
  created_at: number;
  author_name: string;
  author_handle: string | null;
  author_image: string | null;
  avg: number | null;
  rating_count: number;
  my_stars: number | null;
}

export const excerpt = (body: string, n = 200) => {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > n ? `${flat.slice(0, n - 1).trimEnd()}…` : flat;
};

/** posts/<id>/<ver> -> the public URL that serves it. */
export const imageUrl = (key: string | null) => (key ? `/api/${key.replace(/^posts\/(\d+)\/(\w+)$/, "posts/$1/image/$2")}` : null);

export function toCard(r: PostRow): PostCard {
  return {
    id: r.id,
    title: r.title,
    excerpt: excerpt(r.body_head ?? ""),
    image: imageUrl(r.image_key),
    createdAt: r.created_at,
    author: { name: r.author_name, handle: r.author_handle, image: r.author_image },
    avg: r.avg, // full precision: views round for display; optimistic updates stay exact
    ratingCount: r.rating_count ?? 0,
    myStars: r.my_stars ?? null,
  };
}

export async function posts(db: D1Database, userId: string | undefined, tail: string, ...params: unknown[]) {
  const { results } = await db
    .prepare(`${POST_SELECT} ${tail}`)
    .bind(userId ?? "", ...params)
    .all<PostRow>();
  return results.map(toCard);
}

export const COLLECTION_SELECT = `
  SELECT c.id, c.name, c.item_count, c.updated_at, u.name AS owner_name, u.handle AS owner_handle, u.image AS owner_image,
         (SELECT group_concat(coalesce(top.image_key, ''), '|') FROM (
            SELECT cp.image_key FROM collection_item ci JOIN post cp ON cp.id = ci.post_id
            WHERE ci.collection_id = c.id ORDER BY ci.added_at DESC LIMIT 3) top) AS covers
  FROM collection c JOIN "user" u ON u.id = c.user_id
`;

export interface CollectionRow {
  id: number;
  name: string;
  item_count: number;
  updated_at: number;
  owner_name: string;
  owner_handle: string | null;
  owner_image: string | null;
  covers: string | null;
}

export const toCollection = (r: CollectionRow): CollectionSummary => ({
  id: r.id,
  name: r.name,
  itemCount: r.item_count,
  updatedAt: r.updated_at,
  owner: { name: r.owner_name, handle: r.owner_handle, image: r.owner_image } satisfies Author,
  covers: r.covers ? r.covers.split("|").map((k) => imageUrl(k || null)) : [],
});

export async function collections(db: D1Database, tail: string, ...params: unknown[]) {
  const { results } = await db
    .prepare(`${COLLECTION_SELECT} ${tail}`)
    .bind(...params)
    .all<CollectionRow>();
  return results.map(toCollection);
}

/** Normalize user text: trim, collapse runs of spaces (keeps newlines when `multiline`). */
export const clean = (v: unknown, multiline = false) =>
  typeof v === "string"
    ? multiline
      ? v
          .replace(/\r\n?/g, "\n")
          .replace(/[ \t]+/g, " ")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
      : v.trim().replace(/\s+/g, " ")
    : "";
