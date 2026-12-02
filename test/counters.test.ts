import { describe, expect, it } from "bun:test";

import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

/** The trigger-maintained counters (migrations/0002_app.sql) must equal the live counts. */
async function drift() {
  const q = (sql: string) =>
    env.DB.prepare(sql)
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0);
  return {
    postRatings: await q(`SELECT count(*) AS n FROM post p WHERE p.rating_count != (SELECT count(*) FROM rating r WHERE r.post_id = p.id)
                          OR p.rating_sum != coalesce((SELECT sum(stars) FROM rating r WHERE r.post_id = p.id), 0)`),
    collectionItems: await q(
      `SELECT count(*) AS n FROM collection c WHERE c.item_count != (SELECT count(*) FROM collection_item i WHERE i.collection_id = c.id)`,
    ),
    totals: await q(`SELECT count(*) AS n FROM counter WHERE (name = 'posts' AND n != (SELECT count(*) FROM post))
                     OR (name = 'people' AND n != (SELECT count(*) FROM "user"))`),
  };
}
const clean = { postRatings: 0, collectionItems: 0, totals: 0 };

describe("denormalized counters", () => {
  it("match the live tables after seeding, rating, re-rating, unrating, collecting and deleting", async () => {
    await seedDemo();
    expect(await drift()).toEqual(clean);
    const { cookie } = await signUp();
    const put = (stars: number) => call(`/api/posts/3/rating`, { method: "PUT", json: { stars, note: null }, cookie });
    expect((await put(2)).status).toBe(200);
    expect((await put(5)).status).toBe(200);
    expect(await drift()).toEqual(clean);
    expect((await call(`/api/posts/3/rating`, { method: "DELETE", cookie })).status).toBe(200);
    const { id } = (await (await call("/api/collections", { method: "POST", cookie, json: { name: "C", postId: 3 } })).json()) as { id: number };
    await call(`/api/collections/${id}/items/4`, { method: "PUT", cookie });
    expect(await drift()).toEqual(clean);
    await env.DB.prepare(`DELETE FROM post WHERE id = 4`).run(); // cascades to collection_item and rating
    expect(await drift()).toEqual(clean);
    await seedDemo();
  });
});
