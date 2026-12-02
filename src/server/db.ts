import { plainText } from "../shared/markdown";
import type { PostCard, PostStatus } from "../shared/types";

/**
 * One SELECT shape for every list of posts so cards look the same everywhere.
 * Bind the viewer's user id (or "") as the first parameter.
 */
export const POST_SELECT = `
  SELECT p.id, p.title, p.subtitle, substr(p.body, 1, 600) AS body_head, p.cover_key, p.status, p.published_at,
         p.updated_at, p.reading_minutes, p.like_count, p.comment_count,
         u.name AS author_name, u.handle AS author_handle, u.image AS author_image,
         EXISTS (SELECT 1 FROM post_like l WHERE l.post_id = p.id AND l.user_id = ?1) AS liked
  FROM post p
  JOIN "user" u ON u.id = p.user_id
`;

/** Public posts only (lists, search, sitemaps, RSS). */
export const PUBLISHED = `p.status = 'published'`;

export interface PostRow {
  id: number;
  title: string;
  subtitle: string;
  body_head: string;
  cover_key: string | null;
  status: PostStatus;
  published_at: number | null;
  updated_at: number;
  reading_minutes: number;
  like_count: number;
  comment_count: number;
  author_name: string;
  author_handle: string | null;
  author_image: string | null;
  liked: number;
}

export const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Plain-text excerpt of a Markdown body. */
export const excerpt = (body: string, n = 200) => clip(plainText(body), n);

/** posts/<id>/<ver> -> the public URL that serves it. */
export const coverUrl = (key: string | null) => (key ? `/api/${key.replace(/^posts\/(\d+)\/(\w+)$/, "posts/$1/cover/$2")}` : null);

export function toCard(r: PostRow): PostCard {
  return {
    id: r.id,
    title: r.title,
    subtitle: r.subtitle ?? "",
    excerpt: excerpt(r.body_head ?? ""),
    cover: coverUrl(r.cover_key),
    status: r.status,
    publishedAt: r.published_at,
    updatedAt: r.updated_at,
    readingMinutes: r.reading_minutes,
    author: { name: r.author_name, handle: r.author_handle, image: r.author_image },
    likeCount: r.like_count ?? 0,
    commentCount: r.comment_count ?? 0,
    liked: !!r.liked,
  };
}

export async function posts(db: D1Database, userId: string | undefined, tail: string, ...params: unknown[]) {
  const { results } = await db
    .prepare(`${POST_SELECT} ${tail}`)
    .bind(userId ?? "", ...params)
    .all<PostRow>();
  return results.map(toCard);
}

/** Normalize user text: trim, collapse runs of spaces (keeps newlines when `multiline`). */
export const clean = (v: unknown, multiline = false) =>
  typeof v === "string"
    ? multiline
      ? v
          .replace(/\r\n?/g, "\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
      : v.trim().replace(/\s+/g, " ")
    : "";
