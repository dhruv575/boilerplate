/*
 * Design canvas fixtures (dev only). Deterministic, named scenarios that answer the app's
 * /api/* requests inside a canvas frame (`?fixture=<name>`), so every screen and state can be
 * rendered without a database. Shapes are the real response types from src/shared/types.ts.
 *
 * Dates are relative to page load (so "2d" stays "2d"); everything else is fixed.
 */
import type {
  Author,
  CollectionDetail,
  CollectionSummary,
  FeedData,
  MeProfile,
  MyCollections,
  PersonCard,
  PostCard,
  PostDetail,
  ProfileData,
  RatedCard,
  SearchResults,
  SessionUser,
} from "../../shared/types";

export const FIXTURES = ["signed-out", "signed-in", "new-user", "rated", "no-results", "loading", "error"] as const;
export type FixtureName = (typeof FIXTURES)[number];
export const isFixture = (v: string | null): v is FixtureName => !!v && (FIXTURES as readonly string[]).includes(v);

const DAY = 86_400_000;
const now = Date.now();

/** Flat two-tone image as a data URI (hsl, no network). */
function image(h: number, shape: "sun" | "bands" | "peak"): string {
  const fg = `hsl(${(h + 180) % 360} 70% 70%)`;
  const art =
    shape === "sun"
      ? `<circle cx='420' cy='300' r='170' fill='${fg}'/>`
      : shape === "bands"
        ? `<rect y='120' width='600' height='70' fill='${fg}'/><rect y='230' width='600' height='70' fill='${fg}'/>`
        : `<path d='M120 400 L300 110 L480 400 Z' fill='${fg}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400' viewBox='0 0 600 400'><rect width='600' height='400' fill='hsl(${h} 45% 30%)'/>${art}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const author = (name: string, handle: string): Author => ({ name, handle, image: null });
const MAYA = author("Maya Ortiz", "maya");
const SAM = author("Sam Lee", "sam");
const PRIYA = author("Priya Raman", "priya");
const JONAH = author("Jonah Weiss", "jonah");
const AUTHORS = [MAYA, SAM, PRIYA, JONAH];

const TITLES = [
  "A bus map I redrew for my city",
  "The spreadsheet that runs my household",
  "Sketches from a year of octopus drawings",
  "A week of cooking with only one pan",
  "How I built a bookshelf from one sheet of plywood",
  "Shipping a side project nobody asked for",
  "The lost art of writing a good letter",
  "Index funds, explained to my grandmother",
  "Notes from a year of birdwatching in a parking lot",
  "Sourdough, attempt forty-one",
  "A zine about the corner shop",
  "Small tools, sharp edges: a case for boring tech",
];

/** Post 2 (and every third one) has no image, so the generated fallback shows. */
function post(i: number, over: Partial<PostCard> = {}): PostCard {
  return {
    id: 1 + i,
    title: TITLES[i % TITLES.length]!,
    excerpt: "A couple of sentences that say what this is, how it was made and why it might be worth a look.",
    image: i % 3 === 1 ? null : image((i * 47) % 360, (["sun", "bands", "peak"] as const)[i % 3]!),
    createdAt: now - (i + 1) * DAY * 0.8,
    author: AUTHORS[i % AUTHORS.length]!,
    avg: i % 5 === 4 ? null : Math.round((3.4 + ((i * 7) % 15) / 10) * 10) / 10,
    ratingCount: i % 5 === 4 ? 0 : 4 + ((i * 13) % 90),
    myStars: null,
    ...over,
  };
}
export const POSTS = Array.from({ length: 12 }, (_, i) => post(i));

const READER: SessionUser = { id: "u-reader", name: "Alex Rivera", email: "alex@example.com", image: null, handle: "alex" };
const NEWBIE: SessionUser = { ...READER, id: "u-new", name: "Jordan New", handle: "jordan" };

function sessionUser(f: FixtureName): SessionUser | null {
  if (f === "signed-out") return null;
  if (f === "new-user") return NEWBIE;
  return READER;
}

const person = (a: Author, i: number, following = false): PersonCard => ({
  ...a,
  handle: a.handle!,
  bio: "Makes things, writes them down.",
  posts: 3 + i * 4,
  following,
});
const PEOPLE = AUTHORS.map((a, i) => person(a, i, i === 0));

function detail(id: number, f: FixtureName): PostDetail {
  const base = POSTS.find((p) => p.id === id) ?? POSTS[0]!;
  const rated = f === "rated";
  return {
    ...base,
    myStars: rated ? 4 : null,
    body: "I wanted a map that showed what the bus actually does, not what the timetable promises.\n\nSo I rode every route for a month, noted where it bunches and where it waits, and redrew the whole thing on one sheet. Here is what I learned along the way.",
    distribution: [1, 2, 5, 11, 7],
    myNote: rated ? "Clear and specific. The second half earns the title." : null,
    notes: [
      { stars: 5, note: "The best thing I have seen on this all year.", createdAt: now - DAY, user: MAYA },
      { stars: 3, note: "Good work, a little long in the middle.", createdAt: now - 3 * DAY, user: SAM },
    ],
    isOwner: false,
  };
}

function feed(f: FixtureName): FeedData {
  const user = sessionUser(f);
  const fresh = f === "new-user";
  return {
    user,
    stats: { posts: 1240, people: 312, following: user && !fresh ? 4 : 0 },
    trending: POSTS.slice(0, 6),
    latest: POSTS.slice(4, 12),
    following: user && !fresh ? POSTS.slice(6, 12) : [],
    notes: [
      { stars: 5, note: "Changed how I think about my commute.", createdAt: now - DAY, user: MAYA, post: { id: 1, title: TITLES[0]! } },
      { stars: 4, note: "Short, sharp, and useful.", createdAt: now - 2 * DAY, user: SAM, post: { id: 6, title: TITLES[5]! } },
    ],
    people: PEOPLE.slice(1),
  };
}

const collection = (id: number, name: string, owner: Author, items: PostCard[]): CollectionSummary => ({
  id,
  name,
  itemCount: items.length,
  updatedAt: now - id * DAY,
  owner,
  covers: items.slice(0, 3).map((p) => p.image),
});

function collections(owner: Author): CollectionSummary[] {
  return [collection(1, "Read later", owner, POSTS.slice(0, 4)), collection(2, "Cooking", owner, POSTS.slice(3, 6)), collection(3, "Maps", owner, [POSTS[0]!])];
}

const rated = (p: PostCard, stars: number, note: string | null, ago: number): RatedCard => ({
  ...p,
  theirStars: stars,
  theirNote: note,
  ratedAt: now - ago * DAY,
});

function profile(handle: string, f: FixtureName): ProfileData {
  const u = sessionUser(f);
  const owner = u?.handle === handle;
  const fresh = owner && f === "new-user";
  const who: Author = owner ? { name: u!.name, handle: u!.handle, image: null } : (AUTHORS.find((a) => a.handle === handle) ?? MAYA);
  return {
    user: {
      name: who.name,
      handle: who.handle ?? handle,
      image: null,
      bio: fresh ? null : "Draws maps, bakes bread, writes it all down.",
      joinedAt: now - 200 * DAY,
    },
    counts: fresh
      ? { posts: 0, ratings: 0, followers: 0, following: 0, collections: 0 }
      : { posts: 14, ratings: 37, followers: 120, following: 9, collections: 3 },
    isOwner: owner,
    following: !owner && f !== "signed-out" && handle === "maya",
    posts: fresh ? [] : POSTS.slice(0, 5).map((p) => ({ ...p, author: who })),
    collections: fresh ? [] : collections(who),
    recent: fresh ? [] : [rated(POSTS[6]!, 5, "The best thing I have seen on this all year.", 1), rated(POSTS[7]!, 4, null, 2)],
  };
}

function me(f: FixtureName): MeProfile {
  const fresh = f === "new-user";
  const u = sessionUser(f) ?? READER;
  return {
    user: { name: u.name, handle: u.handle, image: null, bio: fresh ? null : "Draws maps, bakes bread, writes it all down.", joinedAt: now - 200 * DAY },
    counts: fresh
      ? { posts: 0, ratings: 0, followers: 0, following: 0, collections: 0 }
      : { posts: 14, ratings: 37, followers: 120, following: 9, collections: 3 },
    completeness: fresh
      ? { photo: false, bio: false, posted: false, following: false, done: 0, total: 4 }
      : { photo: false, bio: true, posted: true, following: true, done: 3, total: 4 },
  };
}

function search(q: string, f: FixtureName): SearchResults {
  if (f === "no-results") return { q, posts: [], people: [] };
  return { q, posts: POSTS.slice(0, 5), people: [PEOPLE[0]!] };
}

function collectionDetail(id: number, f: FixtureName): CollectionDetail {
  const owner = f === "signed-out" ? MAYA : { name: READER.name, handle: READER.handle, image: null };
  const items = POSTS.slice(0, 6);
  return { ...collection(id, "Read later", owner, items), isOwner: f !== "signed-out", items };
}

function mine(f: FixtureName, post: number): MyCollections {
  if (f === "new-user") return { collections: [] };
  return { collections: collections({ name: READER.name, handle: READER.handle, image: null }).map((c) => ({ ...c, hasPost: c.id === 1 && post === 1 })) };
}

export type FixtureResult = { status: number; body: unknown } | "pending";

/** Answer one API request for a scenario. `path` is after /api, with its query string. */
export function resolveFixture(f: FixtureName, method: string, path: string): FixtureResult {
  const url = new URL(path, "http://fixture");
  const p = url.pathname;
  const ok = (body: unknown) => ({ status: 200, body });
  // The session always answers, so loading and error screens show the signed-in chrome.
  if (p === "/session") return ok({ user: sessionUser(f), providers: { github: false, email: true } });
  if (p === "/config") return ok({ providers: { github: false, email: true } });
  if (f === "loading") return "pending";
  if (f === "error") return { status: 500, body: { error: "Something went wrong (fixture)." } };
  if (method !== "GET") return ok({ ok: true });

  const m = (re: RegExp) => re.exec(p);
  let r: RegExpExecArray | null;
  if (p === "/feed") return ok(feed(f));
  if (p === "/search") return ok(search(url.searchParams.get("q") ?? "", f));
  if ((r = m(/^\/posts\/(\d+)$/))) return ok(detail(Number(r[1]), f));
  if ((r = m(/^\/collections\/(\d+)$/))) return ok(collectionDetail(Number(r[1]), f));
  if ((r = m(/^\/users\/([\w-]+)\/(followers|following)$/))) return ok({ people: PEOPLE });
  if ((r = m(/^\/users\/([\w-]+)$/))) return ok(profile(r[1]!, f));
  if (p === "/me/profile") return ok(me(f));
  if (p === "/me/collections") return ok(mine(f, Number(url.searchParams.get("post") ?? 0)));
  if (p.startsWith("/handles/")) return ok({ available: true });
  return { status: 404, body: { error: `No fixture for ${p}.` } };
}
