import { describe, expect, it } from "bun:test";

import { FRIEND_REQUESTS_PER_DAY } from "../src/server/routes/friends";
import type { ArticleDetail, DiscoverData, FriendsData, ProfileData, SearchResults } from "../src/shared/types";
import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

const json = async <T>(r: Response | Promise<Response>) => (await (await r).json()) as T;
const handleOf = async (cookie: string) => (await json<{ user: { handle: string } }>(call("/api/me/profile", { cookie }))).user.handle;

describe("friends", () => {
  it("request -> accept -> friends both ways; counts, inbox, badge, remove", async () => {
    const a = await signUp(undefined, "Ada Friend");
    const b = await signUp(undefined, "Bo Friend");
    const [ha, hb] = await Promise.all([handleOf(a.cookie), handleOf(b.cookie)]);

    expect((await call(`/api/users/${hb}/friend`, { method: "POST" })).status).toBe(401);
    expect((await call(`/api/users/${ha}/friend`, { method: "POST", cookie: a.cookie })).status).toBe(422);

    expect(await json(call(`/api/users/${hb}/friend`, { method: "POST", cookie: a.cookie }))).toEqual({ state: "outgoing" });
    expect((await json<ProfileData>(call(`/api/users/${hb}`, { cookie: a.cookie }))).friend).toBe("outgoing");
    expect((await json<ProfileData>(call(`/api/users/${ha}`, { cookie: b.cookie }))).friend).toBe("incoming");
    expect(await json(call("/api/me/friends/badge", { cookie: b.cookie }))).toEqual({ unseen: 1 });
    const inbox = await json<FriendsData>(call("/api/me/friends", { cookie: b.cookie }));
    expect(inbox.incoming.map((p) => p.handle)).toEqual([ha]);
    await call("/api/me/friends/seen", { method: "POST", cookie: b.cookie });
    expect(await json(call("/api/me/friends/badge", { cookie: b.cookie }))).toEqual({ unseen: 0 });

    expect(await json(call(`/api/users/${ha}/friend/accept`, { method: "POST", cookie: b.cookie }))).toEqual({ state: "friends" });
    const pa = await json<ProfileData>(call(`/api/users/${ha}`, { cookie: b.cookie }));
    expect(pa.friend).toBe("friends");
    expect(pa.counts.friends).toBe(1);
    expect((await json<FriendsData>(call("/api/me/friends", { cookie: a.cookie }))).friends.map((p) => p.handle)).toEqual([hb]);
    expect((await json<{ friends: { handle: string }[] }>(call(`/api/users/${ha}/friends`))).friends.map((p) => p.handle)).toEqual([hb]);

    // Search shows the relation inline.
    const s = await json<SearchResults>(call(`/api/search?q=${encodeURIComponent("Bo Friend")}`, { cookie: a.cookie }));
    expect(s.people.find((p) => p.handle === hb)?.friend).toBe("friends");

    expect(await json(call(`/api/users/${hb}/friend`, { method: "DELETE", cookie: a.cookie }))).toEqual({ state: "none" });
    expect((await json<ProfileData>(call(`/api/users/${hb}`, { cookie: a.cookie }))).counts.friends).toBe(0);
  });

  it("asking someone who already asked you accepts both ways; one row per pair", async () => {
    const a = await signUp();
    const b = await signUp();
    const [ha, hb] = await Promise.all([handleOf(a.cookie), handleOf(b.cookie)]);
    await call(`/api/users/${hb}/friend`, { method: "POST", cookie: a.cookie });
    expect(await json(call(`/api/users/${ha}/friend`, { method: "POST", cookie: b.cookie }))).toEqual({ state: "friends" });
    const rows = await env.DB.prepare(`SELECT count(*) AS n FROM friendship f JOIN "user" u ON u.id IN (f.user_lo, f.user_hi) WHERE u.handle = ?`)
      .bind(ha)
      .first<{ n: number }>();
    expect(rows?.n).toBe(1);
  });

  it("friends' ratings show on the article ('Rated by your friends') and on Discover", async () => {
    await seedDemo();
    const a = await signUp(undefined, "Rater Friend");
    const b = await signUp(undefined, "Reader Friend");
    const [ha, hb] = await Promise.all([handleOf(a.cookie), handleOf(b.cookie)]);
    await call(`/api/users/${hb}/friend`, { method: "POST", cookie: a.cookie });
    await call(`/api/users/${ha}/friend/accept`, { method: "POST", cookie: b.cookie });
    const art = await env.DB.prepare(`SELECT id FROM article LIMIT 1`).first<{ id: number }>();
    await call(`/api/articles/${art!.id}/rating`, { method: "PUT", json: { stars: 4, note: "Worth it." }, cookie: a.cookie });
    const detail = await json<ArticleDetail>(call(`/api/articles/${art!.id}`, { cookie: b.cookie }));
    expect(detail.friendRatings.map((r) => [r.user.handle, r.stars, r.note])).toEqual([[ha, 4, "Worth it."]]);
    const anon = await json<ArticleDetail>(call(`/api/articles/${art!.id}`));
    expect(anon.friendRatings).toEqual([]);
    const d = await json<DiscoverData>(call("/api/discover", { cookie: b.cookie }));
    expect(d.friends[0]?.user.handle).toBe(ha);
  });

  it("sends are rate-limited", async () => {
    const a = await signUp();
    const now = Date.now();
    const me = await env.DB.prepare(`SELECT id FROM "user" WHERE id = (SELECT userId FROM session ORDER BY createdAt DESC LIMIT 1)`).first<{ id: string }>();
    const stmts = [];
    for (let i = 0; i < FRIEND_REQUESTS_PER_DAY; i++) {
      const other = `zz_rate_${i}_${now}`;
      stmts.push(
        env.DB.prepare(`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, 'x', ?, 0, ?, ?)`).bind(
          other,
          `${other}@x.test`,
          now,
          now,
        ),
      );
      const [lo, hi] = me!.id < other ? [me!.id, other] : [other, me!.id];
      stmts.push(
        env.DB.prepare(`INSERT INTO friendship (user_lo, user_hi, requester, addressee, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`).bind(
          lo,
          hi,
          me!.id,
          other,
          now,
        ),
      );
    }
    await env.DB.batch(stmts);
    const target = await signUp();
    const res = await call(`/api/users/${await handleOf(target.cookie)}/friend`, { method: "POST", cookie: a.cookie });
    expect(res.status).toBe(429);
  });
});
