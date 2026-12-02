import { beforeAll, describe, expect, it } from "bun:test";

import { recomputeTrending } from "../src/server/cron";
import { toFtsQuery } from "../src/server/routes/feed";
import type { CollectionDetail, FeedData, MyCollections, PersonCard, PostDetail, ProfileData, SearchResults } from "../src/shared/types";
import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

beforeAll(async () => {
  await seedDemo();
});

const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;
const webp = () => {
  const b = new Uint8Array(64);
  b.set([0x52, 0x49, 0x46, 0x46], 0);
  b.set([0x57, 0x45, 0x42, 0x50], 8);
  return b;
};

describe("public reads", () => {
  it("feed returns the demo data", async () => {
    const res = await call("/api/feed");
    expect(res.status).toBe(200);
    const d = await json<FeedData>(res);
    expect(d.stats.posts).toBe(40);
    expect(d.stats.people).toBeGreaterThanOrEqual(8);
    expect(d.latest.length).toBe(12);
    expect(d.trending.length).toBeGreaterThan(0);
    expect(d.following).toEqual([]); // signed out
    expect(d.people.length).toBeGreaterThan(0);
    for (const n of d.notes) expect(n.note.length).toBeGreaterThan(0);
  });

  it("post detail includes body, distribution and notes", async () => {
    const d = await json<PostDetail>(call("/api/posts/6"));
    expect(d.title).toBe("The case for boring infrastructure");
    expect(d.author.handle).toBe("maya");
    expect(d.body.length).toBeGreaterThan(d.excerpt.length - 2);
    expect(d.distribution.reduce((a, b) => a + b, 0)).toBe(d.ratingCount);
    expect(d.image).toBeNull();
    expect(d.isOwner).toBe(false);
    expect((await call("/api/posts/99999")).status).toBe(404);
    expect((await call("/api/posts/abc")).status).toBe(404);
  });
});

describe("search (FTS5)", () => {
  it("builds safe prefix queries", () => {
    expect(toFtsQuery(`boring "infra" OR -x*`)).toBe(`"boring"* "infra"* "or"* "x"*`);
    expect(toFtsQuery("   ")).toBeNull();
  });

  it("finds posts by title prefix, body and author; people by name", async () => {
    const byTitle = await json<SearchResults>(call("/api/search?q=boring%20infra"));
    expect(byTitle.posts[0]!.title).toBe("The case for boring infrastructure");
    const byAuthor = await json<SearchResults>(call("/api/search?q=okafor"));
    expect(byAuthor.posts.length).toBe(5);
    expect(byAuthor.posts.every((p) => p.author.handle === "maya")).toBe(true);
    expect(byAuthor.people.map((p) => p.handle)).toContain("maya");
    const byBody = await json<SearchResults>(call("/api/search?q=sandwich"));
    expect(byBody.posts.length).toBeGreaterThan(0);
  });

  it("handles junk input", async () => {
    const res = await call(`/api/search?q=${encodeURIComponent('"*()^')}`);
    expect(res.status).toBe(200);
    expect((await json<SearchResults>(res)).posts).toEqual([]);
  });
});

describe("auth-protected routes", () => {
  it.each([
    ["POST", "/api/posts", { title: "x" }],
    ["PATCH", "/api/posts/1", { title: "x" }],
    ["DELETE", "/api/posts/1", undefined],
    ["PUT", "/api/posts/1/rating", { stars: 4 }],
    ["DELETE", "/api/posts/1/rating", undefined],
    ["GET", "/api/me/collections", undefined],
    ["POST", "/api/collections", { name: "x" }],
    ["PUT", "/api/collections/1/items/2", undefined],
    ["PUT", "/api/users/maya/follow", undefined],
  ] as const)("%s %s returns 401 when signed out", async (method, path, body) => {
    const res = await call(path, { method, json: body });
    expect(res.status).toBe(401);
  });

  it("session is null when signed out", async () => {
    const s = await json<{ user: unknown }>(call("/api/session"));
    expect(s.user).toBeNull();
  });
});

describe("posts", () => {
  it("creates, validates, edits and deletes; only the author may change it", async () => {
    const { cookie } = await signUp(undefined, "Writer");
    for (const body of [{}, { title: "  " }, { title: "x".repeat(121) }, { title: "ok", body: "y".repeat(5001) }, { title: "ok", body: 5 }]) {
      expect((await call("/api/posts", { method: "POST", cookie, json: body })).status, JSON.stringify(body).slice(0, 40)).toBe(422);
    }
    const res = await call("/api/posts", { method: "POST", cookie, json: { title: "  Hello   world ", body: "Line one.\r\n\r\n\r\n\r\nLine   two." } });
    expect(res.status).toBe(201);
    const { id } = await json<{ id: number }>(res);
    let d = await json<PostDetail>(call(`/api/posts/${id}`, { cookie }));
    expect(d).toMatchObject({ title: "Hello world", body: "Line one.\n\nLine two.", isOwner: true, author: { name: "Writer" } });

    const other = await signUp();
    expect((await call(`/api/posts/${id}`, { method: "PATCH", cookie: other.cookie, json: { title: "Mine now" } })).status).toBe(403);
    expect((await call(`/api/posts/${id}`, { method: "DELETE", cookie: other.cookie })).status).toBe(403);
    expect((await call(`/api/posts/${id}`, { method: "PATCH", cookie, json: {} })).status).toBe(422);
    expect((await call(`/api/posts/${id}`, { method: "PATCH", cookie, json: { title: "Edited" } })).status).toBe(200);
    d = await json<PostDetail>(call(`/api/posts/${id}`));
    expect(d).toMatchObject({ title: "Edited", body: "Line one.\n\nLine two." });

    const search = await json<SearchResults>(call("/api/search?q=edited"));
    expect(search.posts.map((p) => p.id)).toContain(id);

    expect((await call(`/api/posts/${id}`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await call(`/api/posts/${id}`)).status).toBe(404);
    expect((await json<SearchResults>(call("/api/search?q=edited"))).posts.map((p) => p.id)).not.toContain(id);
  });

  it("stores an image in R2 and serves it immutably", async () => {
    const { cookie } = await signUp();
    const { id } = await json<{ id: number }>(call("/api/posts", { method: "POST", cookie, json: { title: "With image" } }));
    const put = (body: BodyInit, type: string, c = cookie) =>
      call(`/api/posts/${id}/image`, { method: "PUT", cookie: c, headers: { "content-type": type }, body });
    expect((await put("<svg/>", "image/svg+xml")).status).toBe(422);
    expect((await put(new Uint8Array(64), "image/png")).status).toBe(422);
    expect((await put(webp(), "image/webp", (await signUp()).cookie)).status).toBe(403);
    const res = await put(webp(), "image/webp");
    expect(res.status).toBe(200);
    const { image } = await json<{ image: string }>(res);
    expect(image).toMatch(new RegExp(`^/api/posts/${id}/image/[a-z0-9]+$`));
    const got = await call(image);
    expect(got.status).toBe(200);
    expect(got.headers.get("cache-control")).toContain("immutable");
    expect((await json<PostDetail>(call(`/api/posts/${id}`))).image).toBe(image);
    expect((await call(`/api/posts/${id}/image`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await json<PostDetail>(call(`/api/posts/${id}`))).image).toBeNull();
  });
});

describe("ratings", () => {
  it("validates stars 1-5 and upserts", async () => {
    const { cookie } = await signUp();
    for (const stars of [0, 6, 2.5, "4", null]) {
      const res = await call("/api/posts/2/rating", { method: "PUT", cookie, json: { stars } });
      expect(res.status, `stars=${stars}`).toBe(422);
    }
    expect((await call("/api/posts/2/rating", { method: "PUT", cookie, json: { stars: 3, note: "x".repeat(281) } })).status).toBe(422);
    expect((await call("/api/posts/2/rating", { method: "PUT", cookie, json: { stars: 2, note: "meh" } })).status).toBe(200);
    expect((await call("/api/posts/2/rating", { method: "PUT", cookie, json: { stars: 5, note: "  changed   my mind " } })).status).toBe(200);
    const d = await json<PostDetail>(call("/api/posts/2", { cookie }));
    expect(d.myStars).toBe(5);
    expect(d.myNote).toBe("changed my mind");
    expect(d.notes[0]).toMatchObject({ note: "changed my mind", stars: 5 });
    expect((await call("/api/posts/99999/rating", { method: "PUT", cookie, json: { stars: 3 } })).status).toBe(404);
    expect((await call("/api/posts/2/rating", { method: "DELETE", cookie })).status).toBe(200);
    expect((await json<PostDetail>(call("/api/posts/2", { cookie }))).myStars).toBeNull();
  });
});

describe("follows", () => {
  it("follow people; their posts show in the feed; profile counts and lists", async () => {
    const { cookie } = await signUp(undefined, "Follower Person");
    expect((await call("/api/users/nobody_xyz/follow", { method: "PUT", cookie })).status).toBe(404);
    expect((await call("/api/users/ben/follow", { method: "PUT", cookie })).status).toBe(200);
    expect((await call("/api/users/ben/follow", { method: "PUT", cookie })).status).toBe(200); // idempotent
    const d = await json<FeedData>(call("/api/feed", { cookie }));
    expect(d.stats.following).toBe(1);
    expect(d.following.length).toBe(5);
    expect(d.following.every((p) => p.author.handle === "ben")).toBe(true);

    const p = await json<ProfileData>(call("/api/users/ben", { cookie }));
    expect(p.following).toBe(true);
    expect(p.counts.posts).toBe(5);
    expect(p.posts.length).toBe(5);
    const followers = await json<{ people: PersonCard[] }>(call("/api/users/ben/followers"));
    expect(followers.people.map((x) => x.name)).toContain("Follower Person");

    const me = await json<{ user: { handle: string } }>(call("/api/session", { cookie }));
    expect((await call(`/api/users/${me.user.handle}/follow`, { method: "PUT", cookie })).status).toBe(422);
    expect((await call("/api/users/ben/follow", { method: "DELETE", cookie })).status).toBe(200);
    expect((await json<ProfileData>(call("/api/users/ben", { cookie }))).following).toBe(false);
  });

  it("profiles show someone's latest ratings", async () => {
    const { cookie } = await signUp(undefined, "Rater");
    await call("/api/posts/8/rating", { method: "PUT", cookie, json: { stars: 4, note: "Nice." } });
    const s = await json<{ user: { handle: string } }>(call("/api/session", { cookie }));
    const profile = await json<ProfileData>(call(`/api/users/${s.user.handle}`));
    expect(profile.recent[0]).toMatchObject({ id: 8, theirStars: 4, theirNote: "Nice." });
    expect((await call("/api/users/nobody_here_xyz")).status).toBe(404);
  });
});

describe("collections", () => {
  it("create, add, remove, rename, delete; owner-only writes", async () => {
    const { cookie } = await signUp();
    expect((await call("/api/collections", { method: "POST", cookie, json: { name: "  " } })).status).toBe(422);
    expect((await call("/api/collections", { method: "POST", cookie, json: { name: "x".repeat(61) } })).status).toBe(422);
    expect((await call("/api/collections", { method: "POST", cookie, json: { name: "Nope", postId: 99999 } })).status).toBe(404);
    const { id } = await json<{ id: number }>(call("/api/collections", { method: "POST", cookie, json: { name: "Favourites", postId: 6 } }));
    expect((await call(`/api/collections/${id}/items/12`, { method: "PUT", cookie })).status).toBe(200);
    expect((await call(`/api/collections/${id}/items/12`, { method: "PUT", cookie })).status).toBe(200); // idempotent
    expect((await call(`/api/collections/${id}/items/99999`, { method: "PUT", cookie })).status).toBe(404);

    let c = await json<CollectionDetail>(call(`/api/collections/${id}`, { cookie }));
    expect(c).toMatchObject({ name: "Favourites", itemCount: 2, isOwner: true });
    expect(c.items.map((p) => p.id)).toEqual([12, 6]);

    const mine = await json<MyCollections>(call("/api/me/collections?post=6", { cookie }));
    expect(mine.collections.find((x) => x.id === id)).toMatchObject({ hasPost: true, itemCount: 2 });

    const other = await signUp();
    expect((await call(`/api/collections/${id}/items/16`, { method: "PUT", cookie: other.cookie })).status).toBe(403);
    expect((await call(`/api/collections/${id}`, { method: "DELETE", cookie: other.cookie })).status).toBe(403);
    expect((await json<CollectionDetail>(call(`/api/collections/${id}`, { cookie: other.cookie }))).isOwner).toBe(false);

    expect((await call(`/api/collections/${id}/items/6`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await call(`/api/collections/${id}`, { method: "PATCH", cookie, json: { name: "Best" } })).status).toBe(200);
    c = await json<CollectionDetail>(call(`/api/collections/${id}`));
    expect(c).toMatchObject({ name: "Best", itemCount: 1 });
    expect((await call(`/api/collections/${id}`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await call(`/api/collections/${id}`)).status).toBe(404);
  });
});

describe("trending cron", () => {
  it("scores recently well-rated posts, fades old ones, and the feed ranks by it", async () => {
    await env.DB.prepare(`UPDATE post SET trending = 7 WHERE id = 40`).run(); // stale score
    const now = Date.now();
    const { scored } = await recomputeTrending(env, now);
    expect(scored).toBeGreaterThan(0);
    const stale = await env.DB.prepare(`SELECT trending, rating_count FROM post WHERE id = 40`).first<{ trending: number; rating_count: number }>();
    if (stale!.rating_count === 0) expect(stale!.trending).toBe(0);
    const top = await env.DB.prepare(`SELECT id FROM post ORDER BY trending DESC LIMIT 1`).first<{ id: number }>();
    const d = await json<FeedData>(call("/api/feed"));
    expect(d.trending[0]!.id).toBe(top!.id);
    const meta = await env.DB.prepare(`SELECT value FROM app_meta WHERE key = 'trending_at'`).first<{ value: string }>();
    expect(meta?.value).toBe(String(now));
  });
});
