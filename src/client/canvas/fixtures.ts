/*
 * Design canvas fixtures (dev only). Deterministic, named scenarios that answer the app's
 * /api/* requests inside a canvas frame (`?fixture=<name>`), so every screen and state can be
 * rendered without a database. Shapes are the real response types from src/shared/types.ts.
 *
 * Dates are relative to page load (so "2d" stays "2d"); everything else is fixed.
 */
import { renderMarkdown } from "../../shared/markdown";
import type {
  Author,
  Comment,
  FeedData,
  MeProfile,
  MyPosts,
  PersonCard,
  PostCard,
  PostDetail,
  ProfileData,
  SearchResults,
  SessionUser,
} from "../../shared/types";

export const FIXTURES = ["signed-out", "signed-in", "new-user", "owner", "no-results", "loading", "error"] as const;
export type FixtureName = (typeof FIXTURES)[number];
export const isFixture = (v: string | null): v is FixtureName => !!v && (FIXTURES as readonly string[]).includes(v);

const DAY = 86_400_000;
const now = Date.now();

/** Flat two-tone image as a data URI (hsl, no network). */
function image(h: number, shape: "sun" | "bands" | "peak"): string {
  const fg = `hsl(${(h + 180) % 360} 70% 70%)`;
  const art =
    shape === "sun"
      ? `<circle cx='420' cy='200' r='120' fill='${fg}'/>`
      : shape === "bands"
        ? `<rect y='90' width='800' height='60' fill='${fg}'/><rect y='200' width='800' height='60' fill='${fg}'/>`
        : `<path d='M160 400 L400 90 L640 400 Z' fill='${fg}'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='400' viewBox='0 0 800 400'><rect width='800' height='400' fill='hsl(${h} 45% 30%)'/>${art}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const author = (name: string, handle: string): Author => ({ name, handle, image: null });
const MAYA = author("Maya Okafor", "maya");
const THEO = author("Theo Lindqvist", "theo");
const PRIYA = author("Priya Raman", "priya");
const JONAH = author("Jonah Whitfield", "jonah");
const AUTHORS = [MAYA, THEO, PRIYA, JONAH];

const TITLES: [string, string][] = [
  ["The Tuesday soup that saved my winter", "One pot, forty minutes, and a fridge full of odds and ends."],
  ["Walking the old tram line", "A city keeps the shape of what it lost. You just have to look down."],
  ["An emergency fund, explained without the lecture", "How much, where to keep it, and why it is the least exciting money you will ever save."],
  ["Boring technology, a love letter", "The best tool for the job is usually the one your team already understands."],
  ["What I learned rereading my favourite novel", "The book didn't change. I did, and it noticed."],
  ["Why the sky is blue, for the third time", "A physics teacher's last attempt at the question every kid asks."],
  ["Notes from a very small garden", "Three pots on a fire escape, one stubborn tomato, and a lot of patience."],
  ["The case for writing things down", "Memory is a draft. Notes are the edit."],
  ["How a code review should feel", "Kind, specific, and finished before lunch."],
  ["Slow trains through the mountains", "Eleven hours, four changes, no regrets."],
];

/** Post 2 (and every third one) has no cover, so the generated fallback shows. */
function post(i: number, over: Partial<PostCard> = {}): PostCard {
  const [title, subtitle] = TITLES[i % TITLES.length]!;
  return {
    id: 1 + i,
    title,
    subtitle,
    excerpt: "",
    cover: i % 3 === 1 ? null : image((i * 47) % 360, (["sun", "bands", "peak"] as const)[i % 3]!),
    status: "published",
    publishedAt: now - (i + 0.3) * DAY * 0.9,
    updatedAt: now - (i + 0.3) * DAY * 0.9,
    readingMinutes: 3 + ((i * 5) % 9),
    author: AUTHORS[i % AUTHORS.length]!,
    likeCount: i % 4 === 3 ? 0 : 3 + ((i * 13) % 60),
    commentCount: i % 3 === 2 ? 0 : 1 + ((i * 7) % 9),
    liked: false,
    ...over,
  };
}
export const POSTS = Array.from({ length: 10 }, (_, i) => post(i));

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
  bio: "Writes about the long way round.",
  posts: 3 + i * 4,
  following,
});
const PEOPLE = AUTHORS.map((a, i) => person(a, i, i === 0));

const BODY = `The first cold week of the year, I open the fridge and find what every fridge holds in November: half an onion, two carrots going soft, a heel of parmesan, and a bag of spinach with opinions.

## The method

Soup forgives. That is the whole point of it. You need three things:

- something to **soften** (onion, leek, celery)
- something to *simmer* (beans, lentils, a potato)
- something to finish it (lemon, herbs, a spoon of \`miso\`)

> Cook the onions longer than you think. Then a little longer.

### Timing

1. Onions, low heat, twenty minutes.
2. Everything else, covered, twenty more.
3. Taste, salt, taste again.

\`\`\`text
onions 20m -> everything 20m -> taste
\`\`\`

That's it. Read more about stock on [the stock page](https://example.com/stock).`;

function comments(): Comment[] {
  return [
    { id: 1, body: "I made this last night with what was left of a squash. Perfect.", createdAt: now - DAY, user: THEO, canDelete: false },
    { id: 2, body: "The note about onions is the whole lesson. Thank you.", createdAt: now - 0.4 * DAY, user: PRIYA, canDelete: false },
  ];
}

function detail(id: number, f: FixtureName): PostDetail {
  const base = POSTS.find((p) => p.id === id) ?? POSTS[0]!;
  const owner = f === "owner";
  return {
    ...base,
    ...(owner ? { author: { name: READER.name, handle: READER.handle, image: null }, status: "draft" as const, publishedAt: null } : {}),
    liked: f === "signed-in" && id === 1,
    body: BODY,
    html: renderMarkdown(BODY),
    isOwner: owner,
    followingAuthor: f === "signed-in" && base.author.handle === "maya",
    comments: owner ? [] : comments(),
  };
}

function feed(f: FixtureName): FeedData {
  const user = sessionUser(f);
  const fresh = f === "new-user";
  return {
    user,
    latest: POSTS,
    following: user && !fresh ? POSTS.filter((p) => p.author.handle === "maya" || p.author.handle === "theo") : [],
    people: PEOPLE.slice(1),
  };
}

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
      bio: fresh ? null : "Home cook, reluctant gardener. Writing about food that fits into a Tuesday.",
      joinedAt: now - 200 * DAY,
    },
    counts: fresh ? { posts: 0, followers: 0, following: 0 } : { posts: 14, followers: 120, following: 9 },
    isOwner: owner,
    following: !owner && f !== "signed-out" && handle === "maya",
    posts: fresh ? [] : POSTS.slice(0, 5).map((p) => ({ ...p, author: who })),
  };
}

function me(f: FixtureName): MeProfile {
  const fresh = f === "new-user";
  const u = sessionUser(f) ?? READER;
  return {
    user: { name: u.name, handle: u.handle, image: null, bio: fresh ? null : "Writes about maps, bread and the long way round.", joinedAt: now - 200 * DAY },
    counts: fresh ? { posts: 0, drafts: 0, followers: 0, following: 0 } : { posts: 14, drafts: 2, followers: 120, following: 9 },
    completeness: fresh
      ? { photo: false, bio: false, posted: false, following: false, done: 0, total: 4 }
      : { photo: false, bio: true, posted: true, following: true, done: 3, total: 4 },
  };
}

function myPosts(f: FixtureName): MyPosts {
  if (f === "new-user") return { drafts: [], scheduled: [], published: [] };
  const mine = { name: READER.name, handle: READER.handle, image: null };
  return {
    drafts: [post(7, { id: 101, author: mine, status: "draft", publishedAt: null, likeCount: 0, commentCount: 0, updatedAt: now - 3_600_000 })],
    scheduled: [post(9, { id: 102, author: mine, status: "scheduled", publishedAt: now + 1.5 * DAY, likeCount: 0, commentCount: 0 })],
    published: POSTS.slice(0, 4).map((p) => ({ ...p, author: mine })),
  };
}

function search(q: string, f: FixtureName): SearchResults {
  if (f === "no-results") return { q, posts: [], people: [] };
  return { q, posts: POSTS.slice(0, 5), people: [PEOPLE[0]!] };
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
  if ((r = m(/^\/users\/([\w-]+)\/(followers|following)$/))) return ok({ people: PEOPLE });
  if ((r = m(/^\/users\/([\w-]+)$/))) return ok(profile(r[1]!, f));
  if (p === "/me/profile") return ok(me(f));
  if (p === "/me/posts") return ok(myPosts(f));
  if (p.startsWith("/handles/")) return ok({ available: true });
  return { status: 404, body: { error: `No fixture for ${p}.` } };
}
