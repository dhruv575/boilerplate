import { beforeAll, describe, expect, it } from "bun:test";

import { toFtsQuery } from "../src/server/routes/discover";
import { resizedUrl } from "../src/server/routes/images";
import type { ArticleDetail, DiscoverData, ProfileData, SearchResults, ShelvesData } from "../src/shared/types";
import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

beforeAll(async () => {
  await seedDemo();
});

const json = async <T>(res: Response | Promise<Response>) => (await (await res).json()) as T;

describe("public reads", () => {
  it("discover returns the fixture", async () => {
    const res = await call("/api/discover");
    expect(res.status).toBe(200);
    const d = await json<DiscoverData>(res);
    expect(d.stats.publications).toBe(10);
    expect(d.stats.articles).toBe(60);
    expect(d.top).toHaveLength(5);
    expect(d.followsMode).toBe("latest");
  });

  it("discover front page: lead, ranked trending, shelves, tiles, activity — no duplicates", async () => {
    const d = await json<DiscoverData>(call("/api/discover"));
    expect(d.lead).not.toBeNull();
    expect(d.trending.length).toBeGreaterThan(0);
    expect(d.trending.some((a) => a.id === d.lead!.id)).toBe(false);
    expect(new Set(d.trending.map((a) => a.id)).size).toBe(d.trending.length);
    expect(d.shelves.length).toBeGreaterThan(0);
    expect(d.shelves.every((s) => s.reason === "popular" && s.articles.length > 0)).toBe(true);
    expect(d.categoryTiles.map((t) => t.name)).toEqual(d.categories.map((c) => c.name));
    expect(d.activity.ratings).toBeGreaterThanOrEqual(0);
    expect(d.because).toBeNull(); // signed out
    for (const n of d.notes) expect(n.note.length).toBeGreaterThan(0);
  });

  it("article detail includes distribution and notes", async () => {
    const d = await json<ArticleDetail>(call("/api/articles/1"));
    expect(d.title).toBe("The case for boring infrastructure");
    expect(d.distribution.reduce((a, b) => a + b, 0)).toBe(d.ratingCount);
    expect(d.cover).toBeNull();
    expect((await call("/api/articles/99999")).status).toBe(404);
  });
});

describe("search (FTS5)", () => {
  it("builds safe prefix queries", () => {
    expect(toFtsQuery(`boring "infra" OR -x*`)).toBe(`"boring"* "infra"* "or"* "x"*`);
    expect(toFtsQuery("   ")).toBeNull();
  });

  it("finds by title prefix, author and publication", async () => {
    const byTitle = await json<SearchResults>(call("/api/search?q=boring%20infra"));
    expect(byTitle.articles[0].title).toBe("The case for boring infrastructure");

    const byAuthor = await json<SearchResults>(call("/api/search?q=okafor"));
    expect(byAuthor.articles.length).toBe(6);
    expect(byAuthor.articles.every((a) => a.publication.slug === "field-notes")).toBe(true);

    const byPub = await json<SearchResults>(call("/api/search?q=ledger"));
    expect(byPub.publications.map((p) => p.slug)).toContain("the-ledger");
    expect(byPub.articles.length).toBeGreaterThan(0);
  });

  it("handles junk input", async () => {
    const res = await call(`/api/search?q=${encodeURIComponent('"*()^')}`);
    expect(res.status).toBe(200);
    expect((await json<SearchResults>(res)).articles).toEqual([]);
  });
});

describe("auth-protected routes", () => {
  it.each([
    ["PUT", "/api/articles/1/rating", { stars: 4 }],
    ["DELETE", "/api/articles/1/rating", undefined],
    ["PUT", "/api/articles/1/shelf", { status: "want" }],
    ["GET", "/api/me/shelves", undefined],
    ["GET", "/api/me/following", undefined],
    ["PUT", "/api/publications/the-ledger/follow", undefined],
    ["POST", "/api/publications", { url: "example.substack.com" }],
  ] as const)("%s %s returns 401 when signed out", async (method, path, body) => {
    const res = await call(path, { method, json: body });
    expect(res.status).toBe(401);
  });

  it("session is null when signed out", async () => {
    const s = await json<{ user: unknown }>(call("/api/session"));
    expect(s.user).toBeNull();
  });
});

describe("ratings", () => {
  it("validates stars 1-5 and upserts", async () => {
    const { cookie } = await signUp();
    for (const stars of [0, 6, 2.5, "4", null]) {
      const res = await call("/api/articles/2/rating", { method: "PUT", cookie, json: { stars } });
      expect(res.status, `stars=${stars}`).toBe(422);
    }
    const tooLong = await call("/api/articles/2/rating", { method: "PUT", cookie, json: { stars: 3, note: "x".repeat(281) } });
    expect(tooLong.status).toBe(422);

    expect((await call("/api/articles/2/rating", { method: "PUT", cookie, json: { stars: 2, note: "meh" } })).status).toBe(200);
    expect((await call("/api/articles/2/rating", { method: "PUT", cookie, json: { stars: 5, note: "  changed   my mind " } })).status).toBe(200);

    const d = await json<ArticleDetail>(call("/api/articles/2", { cookie }));
    expect(d.myStars).toBe(5);
    expect(d.myNote).toBe("changed my mind");
    expect(d.myStatus).toBe("read"); // rating implies read

    const row = await env.DB.prepare(
      `SELECT count(*) AS n FROM rating r JOIN "user" u ON u.id = r.user_id WHERE r.article_id = 2 AND u.name = 'Test Reader'`,
    ).first<{ n: number }>();
    expect(row?.n).toBe(1);

    expect((await call("/api/articles/99999/rating", { method: "PUT", cookie, json: { stars: 3 } })).status).toBe(404);
    expect((await call("/api/articles/2/rating", { method: "DELETE", cookie })).status).toBe(200);
    expect((await json<ArticleDetail>(call("/api/articles/2", { cookie }))).myStars).toBeNull();
  });
});

describe("shelves and follows", () => {
  it("moves an article between shelves and removes it", async () => {
    const { cookie } = await signUp();
    const put = (status: unknown) => call("/api/articles/5/shelf", { method: "PUT", cookie, json: { status } });

    expect((await put("finished")).status).toBe(422);
    expect((await put("want")).status).toBe(200);
    let s = await json<ShelvesData>(call("/api/me/shelves?status=want", { cookie }));
    expect(s.items.map((a) => a.id)).toEqual([5]);
    expect(s.counts).toEqual({ want: 1, read: 0, shelved: 0 });

    expect((await put("read")).status).toBe(200);
    s = await json<ShelvesData>(call("/api/me/shelves?status=read", { cookie }));
    // Saved is a bookmark: reading it doesn't unsave it.
    expect(s.counts).toEqual({ want: 1, read: 1, shelved: 0 });
    expect(s.items[0]).toMatchObject({ myStatus: "read", saved: true });

    expect((await put(null)).status).toBe(200);
    s = await json<ShelvesData>(call("/api/me/shelves?status=read", { cookie }));
    expect(s.items).toEqual([]);
  });

  it("follows feed discover, and the public profile shows recent ratings", async () => {
    const { cookie } = await signUp(undefined, "Shelf Person");
    await call("/api/publications/the-ledger/follow", { method: "PUT", cookie });
    const d = await json<DiscoverData>(call("/api/discover", { cookie }));
    expect(d.followsMode).toBe("follows");
    expect(d.fromFollows.every((a) => a.publication.slug === "the-ledger")).toBe(true);

    await call("/api/articles/8/rating", { method: "PUT", cookie, json: { stars: 4 } });
    const session = await json<{ user: { handle: string } }>(call("/api/session", { cookie }));
    expect(session.user.handle).toMatch(/^shelfperson/);
    const profile = await json<ProfileData>(call(`/api/users/${session.user.handle}`));
    expect(profile.recent[0]).toMatchObject({ id: 8, theirStars: 4 });

    // Liked it (4+) -> "Because you liked" seeds from it, excludes it, and shelves follow your follows.
    const d2 = await json<DiscoverData>(call("/api/discover", { cookie }));
    expect(d2.because?.seed.id).toBe(8);
    expect(d2.because?.articles.some((a) => a.id === 8)).toBe(false);
    expect(d2.shelves[0].reason).toBe("follows");
  });
});

describe("save for later", () => {
  it("is a bookmark independent of Read", async () => {
    const { cookie } = await signUp();
    const save = (saved: unknown) => call("/api/articles/12/saved", { method: "PUT", cookie, json: { saved } });
    const get = () => json<ArticleDetail>(call("/api/articles/12", { cookie }));
    expect((await call("/api/articles/12/saved", { method: "PUT", json: { saved: true } })).status).toBe(401);
    expect((await save("yes")).status).toBe(422);

    // Rate first: Read, not saved.
    await call("/api/articles/12/rating", { method: "PUT", cookie, json: { stars: 4 } });
    expect(await get()).toMatchObject({ myStatus: "read", saved: false });
    // Save: still Read, now saved and on the Saved shelf.
    expect((await save(true)).status).toBe(200);
    expect(await get()).toMatchObject({ myStatus: "read", saved: true });
    let s = await json<ShelvesData>(call("/api/me/shelves?status=want", { cookie }));
    expect(s.items.map((a) => a.id)).toEqual([12]);
    expect(s.counts).toEqual({ want: 1, read: 1, shelved: 0 });
    // Unsave keeps Read.
    await save(false);
    expect(await get()).toMatchObject({ myStatus: "read", saved: false });

    // Saved, then rated: moves to Read and stays saved.
    await save(true);
    await call("/api/articles/13/saved", { method: "PUT", cookie, json: { saved: true } });
    expect((await json<ArticleDetail>(call("/api/articles/13", { cookie }))).myStatus).toBe("want");
    await call("/api/articles/13/rating", { method: "PUT", cookie, json: { stars: 5 } });
    expect(await json<ArticleDetail>(call("/api/articles/13", { cookie }))).toMatchObject({ myStatus: "read", saved: true });
    // Unsaving a saved-only article removes it from every shelf.
    await call("/api/articles/14/saved", { method: "PUT", cookie, json: { saved: true } });
    await call("/api/articles/14/saved", { method: "PUT", cookie, json: { saved: false } });
    expect(await json<ArticleDetail>(call("/api/articles/14", { cookie }))).toMatchObject({ myStatus: null, saved: false });
    s = await json<ShelvesData>(call("/api/me/shelves", { cookie }));
    expect(s.counts).toEqual({ want: 2, read: 2, shelved: 0 });
  });
});

describe("rating moves Want to Read", () => {
  it("promotes want -> read but leaves shelved alone", async () => {
    const { cookie } = await signUp();
    await call("/api/articles/10/shelf", { method: "PUT", cookie, json: { status: "want" } });
    await call("/api/articles/10/rating", { method: "PUT", cookie, json: { stars: 4 } });
    expect((await json<ArticleDetail>(call("/api/articles/10", { cookie }))).myStatus).toBe("read");
    await call("/api/articles/11/shelf", { method: "PUT", cookie, json: { status: "shelved" } });
    await call("/api/articles/11/rating", { method: "PUT", cookie, json: { stars: 2 } });
    expect((await json<ArticleDetail>(call("/api/articles/11", { cookie }))).myStatus).toBe("shelved");
  });
});

describe("cover resizing", () => {
  it("asks Substack's image CDN for the display width", () => {
    const s3 = "https://substack-post-media.s3.amazonaws.com/public/images/a.png";
    expect(resizedUrl(s3, 320)).toBe(`https://substackcdn.com/image/fetch/w_320,c_limit,f_webp,q_auto:good,fl_progressive:steep/${encodeURIComponent(s3)}`);
    const cdn = `https://substackcdn.com/image/fetch/w_1456,c_limit,f_auto/${encodeURIComponent(s3)}`;
    expect(resizedUrl(cdn, 160)).toContain("/w_160,");
    expect(resizedUrl(cdn, 640)).toContain("/w_640,");
    expect(resizedUrl("https://example.com/a.jpg", 160)).toBe("https://example.com/a.jpg");
  });
});
