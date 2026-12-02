/*
 * Inert, anonymous sample data for MeasuredSkeleton. Shapes match real responses so the
 * skeleton is the real presentation laid out with typical lengths.
 */
import type { CollectionSummary, PersonCard, PostCard, PostDetail, ProfileData, RatedCard } from "../../shared/types";

export const SAMPLE_PERSON: PersonCard = { name: "Sample Person", handle: "sample", image: null, bio: "A short line about them.", posts: 4, following: false };

export const SAMPLE_POST: PostCard = {
  id: 0,
  title: "A typical post title that runs to about two lines",
  excerpt: "A typical one-line excerpt that fills most of the row before it is clipped with an ellipsis.",
  image: null,
  createdAt: Date.now() - 2 * 86_400_000,
  author: { name: "Sample Person", handle: "sample", image: null },
  avg: 4.2,
  ratingCount: 12,
  myStars: null,
};

export const SAMPLE_RATED: RatedCard = { ...SAMPLE_POST, theirStars: 4, theirNote: "A short note about why it was worth it.", ratedAt: 0 };

export const SAMPLE_COLLECTION: CollectionSummary = {
  id: 0,
  name: "A sample collection",
  itemCount: 6,
  updatedAt: 0,
  owner: { name: "Sample Person", handle: "sample", image: null },
  covers: [null, null, null],
};

export const SAMPLE_PROFILE: ProfileData = {
  user: { name: "Sample Person", handle: "sample", image: null, bio: "A short line about what they make.", joinedAt: 0 },
  counts: { posts: 4, ratings: 8, followers: 6, following: 5, collections: 2 },
  isOwner: false,
  following: false,
  posts: [],
  collections: [],
  recent: [],
};

export const SAMPLE_DETAIL: PostDetail = {
  ...SAMPLE_POST,
  body: "A typical body of a few lines. It says what the post is about and why it might be worth a read, in about the length people usually write.",
  distribution: [1, 1, 2, 4, 4],
  notes: [],
  myNote: null,
  isOwner: false,
};

export const samples = <T>(item: T, n: number): T[] => Array.from({ length: n }, (_, i) => ({ ...item, id: -1 - i }) as T);
