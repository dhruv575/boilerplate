/*
 * Inert, anonymous sample data for MeasuredSkeleton. Shapes match real responses so the
 * skeleton is the real presentation laid out with typical lengths.
 */
import type { ArticleCard, ArticleDetail, ProfileData, PublicationSummary, RatedCard } from "../../shared/types";

export const SAMPLE_PUB: PublicationSummary & { ratingCount: number } = {
  id: 0,
  slug: "sample",
  name: "Sample Publication",
  category: "Culture",
  image: null,
  ratingCount: 120,
};

export const SAMPLE_ARTICLE: ArticleCard = {
  id: 0,
  title: "A typical article title that runs to about two lines",
  subtitle: null,
  excerpt: "A typical one-line excerpt that fills most of the row before it is clipped with an ellipsis.",
  url: "#",
  author: "Sample Writer",
  publishedAt: Date.now() - 2 * 86_400_000,
  cover: null,
  publication: SAMPLE_PUB,
  avg: 4.2,
  ratingCount: 12,
  myStatus: null,
  saved: false,
  myStars: null,
};

export const SAMPLE_RATED: RatedCard = { ...SAMPLE_ARTICLE, theirStars: 4, theirNote: "A short note about why it was worth reading.", ratedAt: 0 };

export const SAMPLE_PROFILE: ProfileData = {
  user: { name: "Sample Reader", handle: "reader", image: null, bio: "A short line about what they like to read.", joinedAt: 0 },
  counts: { want: 4, read: 12, shelved: 0, ratings: 8, notes: 3, following: 6, friends: 5 },
  isOwner: false,
  friend: "none",
  recent: [],
  want: [],
};

export const SAMPLE_DETAIL: ArticleDetail = {
  ...SAMPLE_ARTICLE,
  excerpt:
    "A typical excerpt of about three lines. It describes what the article argues and why it is worth reading, without reproducing the body of the post itself.",
  distribution: [1, 1, 2, 4, 4],
  notes: [],
  myNote: null,
  friendRatings: [],
};

export const samples = <T>(item: T, n: number): T[] => Array.from({ length: n }, (_, i) => ({ ...item, id: -1 - i }) as T);
