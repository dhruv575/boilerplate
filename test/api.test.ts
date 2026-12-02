import { beforeAll, describe, expect, it } from "bun:test";

import { publishScheduled } from "../src/server/cron";
import { toFtsQuery } from "../src/server/routes/feed";
import type { Comment, FeedData, MyPosts, PersonCard, PostDetail, ProfileData, SearchResults } from "../src/shared/types";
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
const idOf = async (title: string) => (await env.DB.prepare(`SELECT id FROM post WHERE title = ?`).bind(title).first<{ id: number }>())!.id;
const SOUP = "The weeknight lentil soup I've made forty times";

/** A signed-up writer with one published post. */
async function writerWithPost(name = "Writer") {
  const w = await signUp(undefined, name);
  const { id } = await json<{ id: number }>(call("/api/posts", { method: "POST", cookie: w.cookie, json: { title: "A post", body: "Some words." } }));
  await call(`/api/posts/${id}/publish`, { method: "POST", cookie: w.cookie, json: {} });
  return { ...w, id };
}

describe("public reads", () => {
  it("feed lists published posts only, newest first", async () => {
    const d = await json<FeedData>(call("/api/feed"));
    expect(d.latest.length).toBe(20);
    expect(d.latest.every((p) => p.status === "published")).toBe(true);
    const times = d.latest.map((p) => p.publishedAt!);
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(d.following).toEqual([]); // signed out
    expect(d.people.length).toBeGreaterThan(0);
  });

  it("post detail has sanitized HTML, reading time and comments; drafts are hidden", async () => {
    const d = await json<PostDetail>(call(`/api/posts/${await idOf(SOUP)}`));
    expect(d.author.handle).toBe("maya");
    expect(d.html).toContain("<h2>");
    expect(d.html).not.toContain("<script");
    expect(d.readingMinutes).toBeGreaterThan(0);
    expect(d.isOwner).toBe(false);
    const draft = (await env.DB.prepare(`SELECT id FROM post WHERE status = 'draft'`).first<{ id: number }>())!.id;
    expect((await call(`/api/posts/${draft}`)).status).toBe(404);
    expect((await call("/api/posts/99999")).status).toBe(404);
    expect((await call("/api/posts/abc")).status).toBe(404);
  });
});

describe("search (FTS5)", () => {
  it("builds safe prefix queries", () => {
    expect(toFtsQuery(`boring "infra" OR -x*`)).toBe(`"boring"* "infra"* "or"* "x"*`);
    expect(toFtsQuery("   ")).toBeNull();
  });

  it("finds published posts by title, subtitle and body; people by name", async () => {
    expect((await json<SearchResults>(call("/api/search?q=lentil%20sou"))).posts[0]!.title).toBe(SOUP);
    expect((await json<SearchResults>(call("/api/search?q=porridge"))).posts.map((p) => p.title)).toContain(SOUP);
    const people = await json<SearchResults>(call("/api/search?q=okafor"));
    expect(people.people.map((p) => p.handle)).toContain("maya");
    const drafts = await json<SearchResults>(call("/api/search?q=unfinished%20draft"));
    expect(drafts.posts.every((p) => p.status === "published")).toBe(true);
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
    ["POST", "/api/posts/1/publish", {}],
    ["PUT", "/api/posts/1/like", undefined],
    ["POST", "/api/posts/1/comments", { body: "hi" }],
    ["GET", "/api/me/posts", undefined],
    ["PUT", "/api/users/maya/follow", undefined],
  ] as const)("%s %s returns 401 when signed out", async (method, path, body) => {
    expect((await call(path, { method, json: body })).status).toBe(401);
  });
});

describe("writing and publishing", () => {
  it("drafts, validation, publish, schedule, unpublish; only the author may change it", async () => {
    const { cookie } = await signUp(undefined, "Writer");
    for (const body of [{}, { title: "  " }, { title: "x".repeat(121) }, { title: "ok", body: "y".repeat(100_001) }, { title: "ok", body: 5 }]) {
      expect((await call("/api/posts", { method: "POST", cookie, json: body })).status, JSON.stringify(body).slice(0, 40)).toBe(422);
    }
    const res = await call("/api/posts", {
      method: "POST",
      cookie,
      json: { title: "  Hello   world ", subtitle: "Sub", body: "## Hi\n\n    code\n\nText <b>x</b>" },
    });
    expect(res.status).toBe(201);
    const { id } = await json<{ id: number }>(res);
    let d = await json<PostDetail>(call(`/api/posts/${id}`, { cookie }));
    expect(d).toMatchObject({ title: "Hello world", subtitle: "Sub", status: "draft", publishedAt: null, isOwner: true });
    expect(d.html).toContain("&lt;b&gt;");
    expect((await call(`/api/posts/${id}`)).status).toBe(404); // a draft is private
    expect((await json<MyPosts>(call("/api/me/posts", { cookie }))).drafts.map((p) => p.id)).toEqual([id]);

    const other = await signUp();
    expect((await call(`/api/posts/${id}`, { method: "PATCH", cookie: other.cookie, json: { title: "Mine now" } })).status).toBe(403);
    expect((await call(`/api/posts/${id}/publish`, { method: "POST", cookie: other.cookie, json: {} })).status).toBe(403);
    expect((await call(`/api/posts/${id}`, { method: "PATCH", cookie, json: {} })).status).toBe(422);

    const at = Date.now() + 3_600_000;
    expect(await json(call(`/api/posts/${id}/publish`, { method: "POST", cookie, json: { at } }))).toEqual({ status: "scheduled", publishedAt: at });
    expect((await call(`/api/posts/${id}`)).status).toBe(404);
    expect(await publishScheduled(env, at + 1)).toEqual({ published: 1 }); // the demo's scheduled post is due later
    d = await json<PostDetail>(call(`/api/posts/${id}`));
    expect(d.status).toBe("published");
    expect((await json<FeedData>(call("/api/feed"))).latest.map((p) => p.id)).not.toContain(-1);

    expect((await call(`/api/posts/${id}/unpublish`, { method: "POST", cookie })).status).toBe(200);
    expect((await call(`/api/posts/${id}`)).status).toBe(404);
    expect((await call(`/api/posts/${id}/publish`, { method: "POST", cookie, json: { at: "soon" } })).status).toBe(422);
    expect((await call(`/api/posts/${id}`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await call(`/api/posts/${id}`, { cookie })).status).toBe(404);
  });

  it("cover upload: author only, magic bytes checked, served immutable", async () => {
    const w = await writerWithPost();
    const put = (cookie: string, body: Uint8Array, type = "image/webp") =>
      call(`/api/posts/${w.id}/cover`, { method: "PUT", cookie, body: body as Uint8Array<ArrayBuffer>, headers: { "content-type": type } });
    expect((await put(w.cookie, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).status).toBe(422);
    expect((await put((await signUp()).cookie, webp())).status).toBe(403);
    const res = await put(w.cookie, webp());
    expect(res.status).toBe(200);
    const { cover } = await json<{ cover: string }>(res);
    expect((await json<PostDetail>(call(`/api/posts/${w.id}`))).cover).toBe(cover);
    const img = await call(cover);
    expect(img.headers.get("cache-control")).toContain("immutable");
  });
});

describe("likes and comments", () => {
  it("like is idempotent and counted; comments add, list and delete with permissions", async () => {
    const w = await writerWithPost();
    const reader = await signUp(undefined, "Reader");
    const like = () => call(`/api/posts/${w.id}/like`, { method: "PUT", cookie: reader.cookie });
    expect((await like()).status).toBe(200);
    expect((await like()).status).toBe(200);
    let d = await json<PostDetail>(call(`/api/posts/${w.id}`, { cookie: reader.cookie }));
    expect(d).toMatchObject({ likeCount: 1, liked: true });
    await call(`/api/posts/${w.id}/like`, { method: "DELETE", cookie: reader.cookie });
    expect((await json<PostDetail>(call(`/api/posts/${w.id}`))).likeCount).toBe(0);

    expect((await call(`/api/posts/${w.id}/comments`, { method: "POST", cookie: reader.cookie, json: { body: "  " } })).status).toBe(422);
    const c = await json<Comment>(call(`/api/posts/${w.id}/comments`, { method: "POST", cookie: reader.cookie, json: { body: "Lovely." } }));
    d = await json<PostDetail>(call(`/api/posts/${w.id}`, { cookie: w.cookie }));
    expect(d.commentCount).toBe(1);
    expect(d.comments[0]).toMatchObject({ body: "Lovely.", canDelete: true, user: { name: "Reader" } });
    const stranger = await signUp();
    expect((await call(`/api/posts/${w.id}/comments/${c.id}`, { method: "DELETE", cookie: stranger.cookie })).status).toBe(403);
    expect((await call(`/api/posts/${w.id}/comments/${c.id}`, { method: "DELETE", cookie: w.cookie })).status).toBe(200); // the post's author may
    expect((await json<PostDetail>(call(`/api/posts/${w.id}`))).commentCount).toBe(0);
  });
});

describe("follows", () => {
  it("follow authors; their posts show in the Following feed; profile counts and lists", async () => {
    const { cookie } = await signUp(undefined, "Follower Person");
    expect((await call("/api/users/nobody_xyz/follow", { method: "PUT", cookie })).status).toBe(404);
    expect((await call("/api/users/priya/follow", { method: "PUT", cookie })).status).toBe(200);
    expect((await call("/api/users/priya/follow", { method: "PUT", cookie })).status).toBe(200); // idempotent
    const d = await json<FeedData>(call("/api/feed", { cookie }));
    expect(d.following.length).toBeGreaterThan(0);
    expect(d.following.every((p) => p.author.handle === "priya")).toBe(true);

    const p = await json<ProfileData>(call("/api/users/priya", { cookie }));
    expect(p.following).toBe(true);
    expect(p.posts.length).toBe(p.counts.posts);
    const followers = await json<{ people: PersonCard[] }>(call("/api/users/priya/followers"));
    expect(followers.people.map((x) => x.name)).toContain("Follower Person");

    const me = await json<{ user: { handle: string } }>(call("/api/session", { cookie }));
    expect((await call(`/api/users/${me.user.handle}/follow`, { method: "PUT", cookie })).status).toBe(422);
    expect((await call("/api/users/priya/follow", { method: "DELETE", cookie })).status).toBe(200);
    expect((await json<ProfileData>(call("/api/users/priya", { cookie }))).following).toBe(false);
    expect((await call("/api/users/nobody_here_xyz")).status).toBe(404);
  });
});
