import { beforeAll, describe, expect, it } from "bun:test";

import type { MeProfile, ProfileData, UserRatings } from "../src/shared/types";
import { call, seedDemo, signUp } from "./helpers";

beforeAll(async () => {
  await seedDemo();
});

/** Minimal RIFF/WEBP header; the route checks magic bytes, not decodability. */
const webp = () => {
  const b = new Uint8Array(64);
  b.set([0x52, 0x49, 0x46, 0x46], 0);
  b.set([0x57, 0x45, 0x42, 0x50], 8);
  return b;
};
const me = async (cookie: string) => (await (await call("/api/me/profile", { cookie })).json()) as MeProfile;

describe("profile", () => {
  it("requires a session", async () => {
    expect((await call("/api/me/profile")).status).toBe(401);
    expect((await call("/api/me/profile", { method: "PATCH", json: { bio: "x" } })).status).toBe(401);
  });

  it("new accounts start onboarding and get a valid generated handle", async () => {
    const { cookie } = await signUp(undefined, "Al");
    const m = await me(cookie);
    expect(m.onboarding).toEqual({ step: 1, categories: [], done: false });
    expect(m.user.handle).toMatch(/^[a-z0-9_]{3,20}$/);
    expect(m.completeness).toMatchObject({ photo: false, bio: false, rated: false, following: false, done: 0, total: 4 });
  });

  it("updates name, handle and bio with validation", async () => {
    const { cookie } = await signUp(undefined, "Edit Me");
    const h = `ed_${crypto.randomUUID().slice(0, 6)}`;
    const ok = await call("/api/me/profile", {
      method: "PATCH",
      cookie,
      json: { name: "  Edited   Name ", handle: `@${h.toUpperCase()}`, bio: "Reads economics." },
    });
    expect(ok.status).toBe(200);
    const m = await me(cookie);
    expect(m.user).toMatchObject({ name: "Edited Name", handle: h, bio: "Reads economics." });
    expect(m.completeness.bio).toBe(true);

    const cases: [Record<string, unknown>, number][] = [
      [{ handle: "ab" }, 422],
      [{ handle: "has space" }, 422],
      [{ handle: "admin" }, 422],
      [{ handle: "demo" }, 409], // taken by the seeded demo user
      [{ bio: "x".repeat(161) }, 422],
      [{ name: "" }, 422],
      [{}, 422],
    ];
    for (const [json, status] of cases) {
      expect((await call("/api/me/profile", { method: "PATCH", cookie, json })).status, JSON.stringify(json)).toBe(status);
    }
    await call("/api/me/profile", { method: "PATCH", cookie, json: { bio: "" } });
    expect((await me(cookie)).user.bio).toBeNull();
  });

  it("checks handle availability", async () => {
    const { cookie } = await signUp();
    const j = async (h: string) => (await (await call(`/api/handles/${h}`, { cookie })).json()) as { available: boolean; reason?: string };
    expect(await j("demo")).toMatchObject({ available: false });
    expect(await j("x")).toMatchObject({ available: false });
    expect(await j(`free_${crypto.randomUUID().slice(0, 6)}`)).toEqual({ available: true });
  });

  it("public profile shows bio, counts and the owner flag", async () => {
    const { cookie } = await signUp(undefined, "Owner");
    const h = `own_${crypto.randomUUID().slice(0, 6)}`;
    await call("/api/me/profile", { method: "PATCH", cookie, json: { handle: h, bio: "Hi" } });
    const mine = (await (await call(`/api/users/${h}`, { cookie })).json()) as ProfileData;
    expect(mine).toMatchObject({ isOwner: true, user: { bio: "Hi" } });
    const anon = (await (await call(`/api/users/${h}`)).json()) as ProfileData;
    expect(anon.isOwner).toBe(false);
    expect(anon.counts).toMatchObject({ ratings: 0, notes: 0, following: 0 });
  });
});

describe("avatar upload", () => {
  it("stores a valid image in R2, serves it immutably, and can remove it", async () => {
    const { cookie } = await signUp();
    const res = await call("/api/me/avatar", { method: "PUT", cookie, headers: { "content-type": "image/webp" }, body: webp() });
    expect(res.status).toBe(200);
    const { image } = (await res.json()) as { image: string };
    expect(image).toMatch(/^\/api\/avatars\/[^/]+\/[a-z0-9]+$/);
    const got = await call(image);
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/webp");
    expect(got.headers.get("cache-control")).toContain("immutable");
    const m = await me(cookie);
    expect(m.user.image).toBe(image);
    expect(m.completeness.photo).toBe(true);
    expect((await call("/api/me/avatar", { method: "DELETE", cookie })).status).toBe(200);
    expect((await me(cookie)).user.image).toBeNull();
  });

  it("rejects wrong types, fake images, files over 2 MB, and anonymous uploads", async () => {
    const { cookie } = await signUp();
    const put = (body: BodyInit, type: string) => call("/api/me/avatar", { method: "PUT", cookie, headers: { "content-type": type }, body });
    expect((await put("<svg/>", "image/svg+xml")).status).toBe(422);
    expect((await put(new Uint8Array(64), "image/png")).status).toBe(422);
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(webp().slice(0, 12));
    expect((await put(big, "image/webp")).status).toBe(422);
    expect((await call("/api/me/avatar", { method: "PUT", headers: { "content-type": "image/webp" }, body: webp() })).status).toBe(401);
  });
});

describe("onboarding", () => {
  it("persists progress and categories, drops unknown categories, and finishes", async () => {
    const { cookie } = await signUp();
    const put = async (json: unknown) => (await (await call("/api/me/onboarding", { method: "PUT", cookie, json })).json()) as MeProfile["onboarding"];
    expect(await put({ step: 2 })).toEqual({ step: 2, categories: [], done: false });
    expect(await put({ step: 3, categories: ["Politics", "Technology", "Nope"] })).toEqual({ step: 3, categories: ["Politics", "Technology"], done: false });
    expect((await me(cookie)).onboarding).toMatchObject({ step: 3 }); // resume
    expect(await put({ step: 99, done: true })).toMatchObject({ step: 5, done: true });
  });

  it("suggests publications in chosen categories and recent articles from them", async () => {
    const pubs = (await (await call("/api/onboarding/publications")).json()) as { publications: { slug: string; category: string }[] };
    expect(pubs.publications.length).toBeGreaterThan(0);
    const cat = pubs.publications[0].category;
    const inCat = (await (await call(`/api/onboarding/publications?categories=${encodeURIComponent(cat)}`)).json()) as typeof pubs;
    expect(inCat.publications.every((p) => p.category === cat)).toBe(true);
    const slugs = inCat.publications.slice(0, 3).map((p) => p.slug);
    const arts = (await (await call(`/api/onboarding/articles?pubs=${slugs.join(",")}`)).json()) as { articles: { publication: { slug: string } }[] };
    expect(arts.articles.length).toBeGreaterThan(0);
    expect(arts.articles.every((a) => slugs.includes(a.publication.slug))).toBe(true);
  });
});

describe("ratings view and friends count", () => {
  it("lists a reader's ratings with their stars and note, newest first; /me/profile counts friends", async () => {
    const { cookie } = await signUp(undefined, "Rater View");
    const handle = (await me(cookie)).user.handle!;
    const d = (await (await call("/api/discover")).json()) as { lead?: { id: number }; top: { id: number }[] };
    const ids = [d.lead?.id, ...d.top.map((a) => a.id)].filter((x): x is number => !!x).slice(0, 2);
    await call(`/api/articles/${ids[0]}/rating`, { method: "PUT", cookie, json: { stars: 4, note: "Sharp." } });
    await Bun.sleep(5);
    await call(`/api/articles/${ids[1]}/rating`, { method: "PUT", cookie, json: { stars: 2 } });
    const r = (await (await call(`/api/users/${handle}/ratings`)).json()) as UserRatings;
    expect(r.items.map((i) => i.id)).toEqual([ids[1], ids[0]]);
    expect(r.items[1]).toMatchObject({ theirStars: 4, theirNote: "Sharp." });
    expect(r.items[0]).toMatchObject({ theirStars: 2, theirNote: null });
    expect((await call("/api/users/nobody_here_xyz/ratings")).status).toBe(404);
    const m = await me(cookie);
    expect(m.counts.friends).toBe(0);
    expect(m.counts.ratings).toBe(2);
  });
});
