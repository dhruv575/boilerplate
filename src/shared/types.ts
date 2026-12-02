// Shapes shared by the API (src/server) and the React app (src/client).

export const TITLE_MAX = 120;
export const SUBTITLE_MAX = 200;
export const BODY_MAX = 100_000;
export const COMMENT_MAX = 2000;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  handle: string | null;
}

/** Public identity of a person, as shown on cards and rows. */
export interface Author {
  name: string;
  handle: string | null;
  image: string | null;
}

export type PostStatus = "draft" | "scheduled" | "published";

export interface PostCard {
  id: number;
  title: string;
  subtitle: string;
  /** First ~200 characters of the body as plain text (Markdown stripped). */
  excerpt: string;
  /** Same-origin /api/posts/:id/cover/:ver, or null => generated cover. */
  cover: string | null;
  status: PostStatus;
  /** When it went (or goes, if scheduled) public; null for drafts. */
  publishedAt: number | null;
  updatedAt: number;
  readingMinutes: number;
  author: Author;
  likeCount: number;
  commentCount: number;
  /** The viewer liked it. */
  liked: boolean;
}

export interface Comment {
  id: number;
  body: string;
  createdAt: number;
  user: Author;
  /** The viewer may delete it (they wrote it, or they wrote the post). */
  canDelete: boolean;
}

export interface PostDetail extends PostCard {
  /** Markdown source. */
  body: string;
  /** Sanitized HTML rendered from `body` on the server (src/shared/markdown.ts). */
  html: string;
  isOwner: boolean;
  /** The viewer follows the author. */
  followingAuthor: boolean;
  comments: Comment[];
}

export interface PersonCard extends Author {
  handle: string;
  bio: string | null;
  posts: number;
  /** The viewer follows this person. */
  following: boolean;
}

export interface FeedData {
  user: SessionUser | null;
  /** Newest published posts. */
  latest: PostCard[];
  /** Newest posts from authors the viewer follows (empty when signed out or following no one). */
  following: PostCard[];
  /** Authors to follow. */
  people: PersonCard[];
}

export interface SearchResults {
  q: string;
  posts: PostCard[];
  people: PersonCard[];
}

export interface ProfileData {
  user: { name: string; handle: string; image: string | null; bio: string | null; joinedAt: number };
  counts: { posts: number; followers: number; following: number };
  isOwner: boolean;
  /** The viewer follows this person. */
  following: boolean;
  /** Published posts, newest first. */
  posts: PostCard[];
}

/** GET /api/me/posts: everything the viewer wrote, drafts and scheduled included. */
export interface MyPosts {
  drafts: PostCard[];
  scheduled: PostCard[];
  published: PostCard[];
}

export interface MeProfile {
  user: { name: string; handle: string | null; image: string | null; bio: string | null; joinedAt: number };
  counts: { posts: number; drafts: number; followers: number; following: number };
  completeness: { photo: boolean; bio: boolean; posted: boolean; following: boolean; done: number; total: number };
}
