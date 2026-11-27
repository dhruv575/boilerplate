// Shapes shared by the API (src/server) and the React app (src/client).

export type ShelfStatus = "want" | "read" | "shelved";
export const SHELF_STATUSES: ShelfStatus[] = ["want", "read", "shelved"];
export const CATEGORIES = [
  "Technology", "Finance", "Politics", "Culture", "Science", "History",
  "Food", "Sports", "Health", "Writing", "Design", "Climate",
] as const;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  handle: string | null;
}

export interface PublicationSummary {
  id: number;
  slug: string;
  name: string;
  category: string;
  image: string | null;
}

export interface Publication extends PublicationSummary {
  author: string | null;
  description: string | null;
  url: string;
  articleCount: number;
  ratingCount: number;
  following: boolean;
  lastPolledAt: number | null;
}

export interface ArticleCard {
  id: number;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  url: string;
  author: string | null;
  publishedAt: number;
  cover: string | null; // same-origin /api/img/:id, or null => generated cover
  publication: PublicationSummary;
  avg: number | null;
  ratingCount: number;
  myStatus: ShelfStatus | null;
  myStars: number | null;
}

export interface ReaderNote {
  stars: number;
  note: string;
  createdAt: number;
  user: { name: string; handle: string | null; image: string | null };
}

export interface ArticleDetail extends ArticleCard {
  distribution: [number, number, number, number, number]; // counts for 1..5
  notes: ReaderNote[];
  myNote: string | null;
}

export interface DiscoverData {
  user: SessionUser | null;
  stats: { publications: number; articles: number; following: number; newFromFollows: number };
  top: ArticleCard[];
  fromFollows: ArticleCard[];
  followsMode: "follows" | "latest";
  categories: { name: string; count: number }[];
  suggestions: (PublicationSummary & { ratingCount: number })[];
}

export interface SearchResults {
  q: string;
  articles: ArticleCard[];
  publications: (PublicationSummary & { ratingCount: number })[];
}

export interface ShelvesData {
  counts: Record<ShelfStatus, number>;
  items: ArticleCard[];
}

export interface ProfileData {
  user: { name: string; handle: string; image: string | null; joinedAt: number };
  counts: Record<ShelfStatus, number> & { ratings: number };
  read: ArticleCard[];
  want: ArticleCard[];
}
