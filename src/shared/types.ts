// Shapes shared by the API (src/server) and the React app (src/client).

export const TITLE_MAX = 120;
export const BODY_MAX = 5000;
export const NOTE_MAX = 280;
export const COLLECTION_NAME_MAX = 60;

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

export interface PostCard {
  id: number;
  title: string;
  /** First ~200 characters of the body, whitespace collapsed. */
  excerpt: string;
  /** Same-origin /api/posts/:id/image/:ver, or null => generated cover. */
  image: string | null;
  createdAt: number;
  author: Author;
  avg: number | null;
  ratingCount: number;
  myStars: number | null;
}

export interface ReaderNote {
  stars: number;
  note: string;
  createdAt: number;
  user: Author;
}

export interface PostDetail extends PostCard {
  body: string;
  distribution: [number, number, number, number, number]; // counts for 1..5
  notes: ReaderNote[];
  myNote: string | null;
  isOwner: boolean;
}

export interface PersonCard extends Author {
  handle: string;
  bio: string | null;
  posts: number;
  /** The viewer follows this person. */
  following: boolean;
}

export interface RecentNote extends ReaderNote {
  post: { id: number; title: string };
}

export interface FeedData {
  user: SessionUser | null;
  stats: { posts: number; people: number; following: number };
  /** Ranked by the trending cron (recent ratings, decayed); newest when nothing is rated yet. */
  trending: PostCard[];
  latest: PostCard[];
  /** Newest posts from people the viewer follows (empty when signed out or following no one). */
  following: PostCard[];
  notes: RecentNote[];
  /** People to follow. */
  people: PersonCard[];
}

export interface SearchResults {
  q: string;
  posts: PostCard[];
  people: PersonCard[];
}

export interface CollectionSummary {
  id: number;
  name: string;
  itemCount: number;
  updatedAt: number;
  owner: Author;
  /** Up to three post images for the tile (null => generated). */
  covers: (string | null)[];
}

export interface CollectionDetail extends CollectionSummary {
  isOwner: boolean;
  items: PostCard[];
}

/** GET /api/me/collections?post=:id — the viewer's collections, with whether each holds the post. */
export interface MyCollections {
  collections: (CollectionSummary & { hasPost: boolean })[];
}

export interface ProfileData {
  user: { name: string; handle: string; image: string | null; bio: string | null; joinedAt: number };
  counts: { posts: number; ratings: number; followers: number; following: number; collections: number };
  isOwner: boolean;
  /** The viewer follows this person. */
  following: boolean;
  posts: PostCard[];
  collections: CollectionSummary[];
  /** Latest ratings (their stars and note), newest first. */
  recent: RatedCard[];
}

/** A post card plus one person's rating of it. */
export type RatedCard = PostCard & { theirStars: number; theirNote: string | null; ratedAt: number };

export interface MeProfile {
  user: { name: string; handle: string | null; image: string | null; bio: string | null; joinedAt: number };
  counts: { posts: number; ratings: number; followers: number; following: number; collections: number };
  completeness: { photo: boolean; bio: boolean; posted: boolean; following: boolean; done: number; total: number };
}
