/*
 * Design canvas fixtures (dev only). Deterministic, named scenarios that answer the app's
 * /api/* requests inside a canvas frame (`?fixture=<name>`), so every screen and state can be
 * rendered without a database. Shapes are the real response types from src/shared/types.ts.
 *
 * Dates are relative to page load (so "2d" stays "2d"); everything else is fixed.
 */
import type {
  ArticleCard,
  ArticleDetail,
  DiscoverData,
  FriendsData,
  MeProfile,
  ProfileData,
  Publication,
  PublicationSummary,
  RatedCard,
  SearchResults,
  SessionUser,
  ShelvesData,
} from "../../shared/types";

export const FIXTURES = ["signed-out", "signed-in", "new-reader", "rated", "followed", "no-results", "onboarding", "loading", "error"] as const;
export type FixtureName = (typeof FIXTURES)[number];
export const isFixture = (v: string | null): v is FixtureName => !!v && (FIXTURES as readonly string[]).includes(v);

const DAY = 86_400_000;
const now = Date.now();

/** Flat two-tone cover as a data URI (hsl, no network). */
function cover(h: number, shape: "sun" | "bands" | "peak"): string {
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

const pub = (id: number, slug: string, name: string, category: string): PublicationSummary => ({ id, slug, name, category, image: null });
export const PUBS = [
  pub(1, "the-long-read", "The Long Read", "Culture"),
  pub(2, "margin-notes", "Margin Notes", "Finance"),
  pub(3, "field-guide", "Field Guide", "Science"),
  pub(4, "small-kitchen", "Small Kitchen", "Food"),
  pub(5, "civic-desk", "Civic Desk", "Politics"),
  pub(6, "build-log", "Build Log", "Technology"),
];

const TITLES = [
  "Why every city is quietly rebuilding its bus network",
  "The spreadsheet that runs the world economy",
  "What octopuses know about memory that we don't",
  "A week of cooking with only one pan",
  "How a county election is actually counted",
  "Shipping software when nobody reads the docs",
  "The lost art of writing a good letter",
  "Index funds, explained to my grandmother",
  "Notes from a year of birdwatching in a parking lot",
  "Bread is a technology, and it is still improving",
  "The long tail of local news",
  "Small tools, sharp edges: a case for boring tech",
];

/** Article 102 (and every third one) has no cover, so the generated fallback shows. */
function article(i: number, over: Partial<ArticleCard> = {}): ArticleCard {
  const id = 101 + i;
  const p = PUBS[i % PUBS.length]!;
  return {
    id,
    title: TITLES[i % TITLES.length]!,
    subtitle: i % 2 ? null : "A short subtitle that sets up the argument",
    excerpt: "An excerpt of a couple of sentences that says what the piece argues and why it is worth reading, without the body of the post.",
    url: `https://${p.slug}.substack.com/p/story-${id}`,
    author: ["Maya Ortiz", "Sam Lee", "Priya Raman", "Jonah Weiss"][i % 4]!,
    publishedAt: now - (i + 1) * DAY * 0.8,
    cover: i % 3 === 1 ? null : cover((i * 47) % 360, (["sun", "bands", "peak"] as const)[i % 3]!),
    publication: p,
    avg: i % 5 === 4 ? null : Math.round((3.4 + ((i * 7) % 15) / 10) * 10) / 10,
    ratingCount: i % 5 === 4 ? 0 : 4 + ((i * 13) % 90),
    myStatus: null,
    saved: false,
    myStars: null,
    ...over,
  };
}
export const ARTICLES = Array.from({ length: 12 }, (_, i) => article(i));

const person = (name: string, handle: string) => ({ name, handle, image: null });
const MAYA = person("Maya Ortiz", "maya");
const SAM = person("Sam Lee", "sam");
const PRIYA = person("Priya Raman", "priya");

const READER: SessionUser = {
  id: "u-reader",
  name: "Alex Reader",
  email: "alex@example.com",
  image: null,
  handle: "alex",
  onboarding: { step: 5, categories: ["Culture", "Science"], done: true },
};
const NEWBIE: SessionUser = { ...READER, id: "u-new", name: "Jordan New", handle: "jordan", onboarding: { step: 1, categories: [], done: false } };

function sessionUser(f: FixtureName): SessionUser | null {
  if (f === "signed-out") return null;
  if (f === "onboarding" || f === "new-reader") return NEWBIE;
  return READER;
}

function detail(id: number, f: FixtureName): ArticleDetail {
  const base = ARTICLES.find((a) => a.id === id) ?? ARTICLES[0]!;
  const rated = f === "rated";
  return {
    ...base,
    myStars: rated ? 4 : null,
    myStatus: rated ? "read" : null,
    distribution: [1, 2, 5, 11, 7],
    myNote: rated ? "Clear and specific. The second half earns the headline." : null,
    notes: [
      { stars: 5, note: "The best explainer on this I have read all year.", createdAt: now - DAY, user: MAYA },
      { stars: 3, note: "Good reporting, a little long in the middle.", createdAt: now - 3 * DAY, user: SAM },
    ],
    friendRatings: f === "signed-out" ? [] : [{ stars: 4, note: "Sent this to my whole team.", createdAt: now - 2 * DAY, user: PRIYA }],
  };
}

function discover(f: FixtureName): DiscoverData {
  const user = sessionUser(f);
  const following = user && f !== "new-reader" ? 4 : 0;
  return {
    user,
    stats: { publications: 1240, articles: 48210, following, newFromFollows: following ? 6 : 0 },
    lead: ARTICLES[0]!,
    trending: ARTICLES.slice(1, 9),
    trendingRated: true,
    top: ARTICLES.slice(2, 8),
    fromFollows: following ? ARTICLES.slice(6, 12) : [],
    followsMode: following ? "follows" : "latest",
    categories: PUBS.map((p, i) => ({ name: p.category, count: 120 - i * 9 })),
    suggestions: PUBS.map((p, i) => ({ ...p, ratingCount: 900 - i * 120 })),
    shelves: [
      { name: "Science", reason: "topics", articles: ARTICLES.slice(3, 9) },
      { name: "Popular this week", reason: "popular", articles: ARTICLES.slice(4, 10) },
    ],
    because: user ? { seed: { id: 101, title: TITLES[0]! }, articles: ARTICLES.slice(8, 12) } : null,
    notes: [
      {
        stars: 5,
        note: "Changed how I think about my commute.",
        createdAt: now - DAY,
        user: MAYA,
        article: { id: 101, title: TITLES[0]!, publication: "The Long Read" },
      },
      { stars: 4, note: "Short, sharp, and useful.", createdAt: now - 2 * DAY, user: SAM, article: { id: 106, title: TITLES[5]!, publication: "Build Log" } },
    ],
    friends:
      user && f !== "new-reader"
        ? [
            {
              stars: 4,
              note: "Worth it for the charts alone.",
              createdAt: now - DAY,
              user: PRIYA,
              article: { id: 102, title: TITLES[1]!, publication: "Margin Notes", cover: null },
            },
          ]
        : [],
    activity: { ratings: 18_420, notes: 3_210, readers: 2_140, ratingsToday: 96 },
    categoryTiles: PUBS.map((p, i) => ({ name: p.category, count: 120 - i * 9, cover: ARTICLES[i]!.cover })),
  };
}

function publication(slug: string, f: FixtureName): { publication: Publication; articles: ArticleCard[] } {
  const p = PUBS.find((x) => x.slug === slug) ?? PUBS[0]!;
  return {
    publication: {
      ...p,
      author: "Maya Ortiz",
      description: "Long-form reporting on how places work, one story a week.",
      url: `https://${p.slug}.substack.com`,
      articleCount: 214,
      ratingCount: 1_890,
      following: f === "followed",
      lastPolledAt: now - 3_600_000,
    },
    articles: ARTICLES.slice(0, 8).map((a) => ({ ...a, publication: p })),
  };
}

const rated = (a: ArticleCard, stars: number, note: string | null, ago: number): RatedCard => ({
  ...a,
  theirStars: stars,
  theirNote: note,
  ratedAt: now - ago * DAY,
});

function profile(handle: string, f: FixtureName): ProfileData {
  const owner = sessionUser(f)?.handle === handle;
  const who = owner ? READER : handle === "sam" ? SAM : MAYA;
  return {
    user: { name: who.name, handle: who.handle ?? handle, image: null, bio: "Reads about cities, money and food. Rates honestly.", joinedAt: now - 200 * DAY },
    counts: { want: 6, read: 41, shelved: 2, ratings: 37, notes: 12, following: 9, friends: 14 },
    isOwner: owner,
    friend: owner ? "self" : f === "signed-out" ? "none" : "friends",
    recent: [
      rated(ARTICLES[0]!, 5, "The best explainer on this I have read all year.", 1),
      rated(ARTICLES[1]!, 4, null, 2),
      rated(ARTICLES[2]!, 3, "Good, but it buries the lede.", 4),
    ],
    want: ARTICLES.slice(5, 9).map((a) => ({ ...a, saved: true, myStatus: "want" as const })),
  };
}

function me(f: FixtureName): MeProfile {
  const fresh = f === "new-reader" || f === "onboarding";
  const u = sessionUser(f) ?? READER;
  return {
    user: { name: u.name, handle: u.handle, image: null, bio: fresh ? null : "Reads about cities, money and food. Rates honestly.", joinedAt: now - 200 * DAY },
    counts: fresh
      ? { read: 0, want: 0, ratings: 0, notes: 0, following: 0, friends: 0 }
      : { read: 41, want: 6, ratings: 37, notes: 12, following: 9, friends: 14 },
    completeness: fresh
      ? { photo: false, bio: false, rated: false, following: false, done: 0, total: 4 }
      : { photo: false, bio: true, rated: true, following: true, done: 3, total: 4 },
    onboarding: u.onboarding ?? null,
  };
}

function search(q: string, f: FixtureName): SearchResults {
  if (f === "no-results") return { q, articles: [], publications: [], people: [] };
  return {
    q,
    articles: ARTICLES.slice(0, 5),
    publications: PUBS.slice(0, 2).map((p) => ({ ...p, ratingCount: 420 })),
    people: [{ ...MAYA, friend: "none" }],
  };
}

const shelves = (f: FixtureName): ShelvesData =>
  f === "new-reader"
    ? { counts: { want: 0, read: 0, shelved: 0 }, items: [] }
    : {
        counts: { want: 2, read: 4, shelved: 1 },
        items: ARTICLES.slice(0, 7).map((a, i) => ({
          ...a,
          myStatus: i < 4 ? "read" : i < 6 ? "want" : "shelved",
          myStars: i < 4 ? 5 - (i % 3) : null,
          saved: i >= 4,
        })),
      };

const friends = (): FriendsData => ({
  incoming: [{ ...SAM, at: now - DAY, unseen: true }],
  outgoing: [{ ...PRIYA, at: now - 2 * DAY }],
  friends: [
    { ...MAYA, at: now - 40 * DAY },
    { ...person("Jonah Weiss", "jonah"), at: now - 90 * DAY },
  ],
});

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
  if (p === "/discover") return ok(discover(f));
  if (p === "/search") return ok(search(url.searchParams.get("q") ?? "", f));
  if ((r = m(/^\/articles\/(\d+)$/))) return ok(detail(Number(r[1]), f));
  if ((r = m(/^\/publications\/([\w-]+)$/))) return ok(publication(r[1]!, f));
  if ((r = m(/^\/categories\/([\w-]+)$/)))
    return ok({ articles: ARTICLES.slice(0, 8), publications: PUBS.slice(0, 3).map((p) => ({ ...p, ratingCount: 300 })) });
  if ((r = m(/^\/users\/([\w-]+)\/friends$/))) return ok({ name: MAYA.name, friends: friends().friends });
  if ((r = m(/^\/users\/([\w-]+)\/ratings$/))) return ok({ name: MAYA.name, handle: r[1], items: profile(r[1]!, f).recent });
  if ((r = m(/^\/users\/([\w-]+)$/))) return ok(profile(r[1]!, f));
  if (p === "/me/profile") return ok(me(f));
  if (p === "/me/shelves") return ok(shelves(f));
  if (p === "/me/following") return ok({ publications: f === "new-reader" ? [] : PUBS.slice(0, 4) });
  if (p === "/me/friends") return ok(friends());
  if (p === "/me/friends/badge") return ok({ unseen: f === "signed-in" ? 1 : 0 });
  if (p === "/onboarding/articles") return ok({ articles: ARTICLES.slice(0, 6) });
  if (p.startsWith("/handles/")) return ok({ available: true });
  return { status: 404, body: { error: `No fixture for ${p}.` } };
}
