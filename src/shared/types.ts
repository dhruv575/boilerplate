// Shapes shared by the API (src/server) and the React app (src/client).

export type ShelfStatus = "want" | "read" | "shelved";
export const SHELF_STATUSES: ShelfStatus[] = ["want", "read", "shelved"];
/** A fresh deploy shows "loading the library" on Discover until it has this many articles. */
export const WARM_ARTICLES = 20;

export const CATEGORIES = [
  "Technology",
  "Finance",
  "Politics",
  "Culture",
  "Science",
  "History",
  "Food",
  "Sports",
  "Health",
  "Writing",
  "Design",
  "Climate",
] as const;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  handle: string | null;
  /** Onboarding progress; null for accounts that predate onboarding. */
  onboarding?: Onboarding | null;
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
  /** Save for later: independent of myStatus (a rated, Read article can still be saved). */
  saved: boolean;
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
  /** The viewer's friends who rated this article (signed in, has friends). */
  friendRatings: FriendRating[];
}

/** Viewer's relation to another reader. */
export type FriendState = "none" | "outgoing" | "incoming" | "friends" | "self";
export interface FriendPerson {
  name: string;
  handle: string | null;
  image: string | null;
  /** When the request was sent / the friendship began. */
  at: number;
}
export interface FriendsData {
  incoming: (FriendPerson & { unseen: boolean })[];
  outgoing: FriendPerson[];
  friends: FriendPerson[];
}
export interface FriendRating {
  stars: number;
  note: string | null;
  createdAt: number;
  user: { name: string; handle: string | null; image: string | null };
}
/** Discover strip: what friends rated lately. */
export interface FriendActivity extends FriendRating {
  article: { id: number; title: string; publication: string; cover: string | null };
}

export interface DiscoverData {
  user: SessionUser | null;
  stats: { publications: number; articles: number; following: number; newFromFollows: number };
  top: ArticleCard[];
  fromFollows: ArticleCard[];
  followsMode: "follows" | "latest";
  categories: { name: string; count: number }[];
  suggestions: (PublicationSummary & { ratingCount: number })[];
  /** Front page. All real data; sections are empty rather than faked. */
  lead: ArticleCard | null;
  /** Ranked: recent ratings first, then newest from the most-followed publications. */
  trending: ArticleCard[];
  /** "trending" is rating-based only when `trendingRated` is true. */
  trendingRated: boolean;
  shelves: { name: string; reason: "follows" | "topics" | "popular"; articles: ArticleCard[] }[];
  because: { seed: { id: number; title: string }; articles: ArticleCard[] } | null;
  notes: RecentNote[];
  /** Friends' recent ratings and notes (empty when signed out or no friends). */
  friends: FriendActivity[];
  activity: { ratings: number; notes: number; readers: number; ratingsToday: number };
  /** Category browser: latest covered article per category, for an image tile. */
  categoryTiles: { name: string; count: number; cover: string | null }[];
}

export interface RecentNote {
  stars: number;
  note: string;
  createdAt: number;
  user: { name: string; handle: string | null; image: string | null };
  article: { id: number; title: string; publication: string };
}

export interface SearchResults {
  q: string;
  articles: ArticleCard[];
  publications: (PublicationSummary & { ratingCount: number })[];
  people: { name: string; handle: string; image: string | null; friend: FriendState }[];
}

export interface ShelvesData {
  counts: Record<ShelfStatus, number>;
  items: ArticleCard[];
}

export interface ProfileData {
  user: { name: string; handle: string; image: string | null; bio: string | null; joinedAt: number };
  counts: Record<ShelfStatus, number> & { ratings: number; notes: number; following: number; friends: number };
  isOwner: boolean;
  /** The viewer's relation to this reader. */
  friend: FriendState;
  /** Latest ratings (their stars and note), newest first. Same rows for the owner and visitors. */
  recent: RatedCard[];
  /** Saved for later, newest first. */
  want: ArticleCard[];
}

/** An article card plus one reader's rating of it. */
export type RatedCard = ArticleCard & { theirStars: number; theirNote: string | null; ratedAt: number };

/** GET /api/users/:handle/ratings: a reader's ratings, newest first (their stars and note on each card). */
export interface UserRatings {
  name: string;
  handle: string;
  items: RatedCard[];
}

export interface Onboarding {
  /** 1 handle+photo, 2 categories, 3 follow, 4 rate, 5 finished */
  step: number;
  categories: string[];
  done: boolean;
}

export interface MeProfile {
  user: { name: string; handle: string | null; image: string | null; bio: string | null; joinedAt: number };
  counts: { read: number; want: number; ratings: number; notes: number; following: number; friends: number };
  completeness: { photo: boolean; bio: boolean; rated: boolean; following: boolean; done: number; total: number };
  onboarding: Onboarding | null;
}
