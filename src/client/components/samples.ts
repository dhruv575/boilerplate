/*
 * Inert, anonymous sample data for MeasuredSkeleton. Shapes match real responses so the
 * skeleton is the real presentation laid out with typical lengths.
 */
import type { PersonCard, PostCard, PostDetail, ProfileData } from "../../shared/types";

export const SAMPLE_PERSON: PersonCard = { name: "Sample Person", handle: "sample", image: null, bio: "A short line about them.", posts: 4, following: false };

export const SAMPLE_POST: PostCard = {
  id: 0,
  title: "A typical post title that runs to about two lines",
  subtitle: "A typical one-line subtitle that fills most of the row before it wraps once.",
  excerpt: "",
  cover: null,
  status: "published",
  publishedAt: Date.now() - 2 * 86_400_000,
  updatedAt: 0,
  readingMinutes: 6,
  author: { name: "Sample Person", handle: "sample", image: null },
  likeCount: 12,
  commentCount: 3,
  liked: false,
};

export const SAMPLE_PROFILE: ProfileData = {
  user: { name: "Sample Person", handle: "sample", image: null, bio: "A short line about what they write.", joinedAt: 0 },
  counts: { posts: 4, followers: 6, following: 5 },
  isOwner: false,
  following: false,
  posts: [],
};

const PARA =
  "<p>A typical paragraph of a post. It runs for a few lines, says what the post is about and why it might be worth reading, in about the length people usually write.</p>";

export const SAMPLE_DETAIL: PostDetail = {
  ...SAMPLE_POST,
  body: "",
  html: `${PARA}\n${PARA}\n${PARA}`,
  isOwner: false,
  followingAuthor: false,
  comments: [],
};

export const samples = <T>(item: T, n: number): T[] => Array.from({ length: n }, (_, i) => ({ ...item, id: -1 - i }) as T);
