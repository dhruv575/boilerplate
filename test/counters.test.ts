import { describe, expect, it } from "bun:test";

import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

/** The trigger-maintained counters (migrations/0005_counters.sql) must equal the live counts. */
async function drift() {
  const q = (sql: string) =>
    env.DB.prepare(sql)
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0);
  return {
    articleRatings: await q(`SELECT count(*) AS n FROM article a WHERE a.rating_count != (SELECT count(*) FROM rating r WHERE r.article_id = a.id)
                             OR a.rating_sum != coalesce((SELECT sum(stars) FROM rating r WHERE r.article_id = a.id), 0)`),
    articleCategory: await q(`SELECT count(*) AS n FROM article a JOIN publication p ON p.id = a.publication_id WHERE a.category IS NOT p.category`),
    pubCounts: await q(`SELECT count(*) AS n FROM publication p WHERE p.article_count != (SELECT count(*) FROM article a WHERE a.publication_id = p.id)
                        OR p.rating_count != (SELECT count(*) FROM rating r JOIN article a ON a.id = r.article_id WHERE a.publication_id = p.id)
                        OR p.follower_count != (SELECT count(*) FROM follow f WHERE f.publication_id = p.id)`),
    totals: await q(`SELECT count(*) AS n FROM counter WHERE (name = 'articles' AND n != (SELECT count(*) FROM article))
                     OR (name = 'publications' AND n != (SELECT count(*) FROM publication))`),
  };
}
const clean = { articleRatings: 0, articleCategory: 0, pubCounts: 0, totals: 0 };

describe("denormalized counters", () => {
  it("match the live tables after seeding, rating, re-rating, unrating, following and unfollowing", async () => {
    await seedDemo();
    expect(await drift()).toEqual(clean);
    const { cookie } = await signUp();
    const a = await env.DB.prepare(`SELECT a.id, p.slug FROM article a JOIN publication p ON p.id = a.publication_id LIMIT 1`).first<{
      id: number;
      slug: string;
    }>();
    const put = (stars: number) => call(`/api/articles/${a!.id}/rating`, { method: "PUT", json: { stars, note: null }, cookie });
    expect((await put(2)).status).toBe(200);
    expect((await put(5)).status).toBe(200);
    expect(await drift()).toEqual(clean);
    expect((await call(`/api/articles/${a!.id}/rating`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await call(`/api/publications/${a!.slug}/follow`, { method: "PUT", cookie })).status).toBe(200);
    expect(await drift()).toEqual(clean);
    expect((await call(`/api/publications/${a!.slug}/follow`, { method: "DELETE", cookie })).status).toBe(200);
    await env.DB.prepare(`DELETE FROM article WHERE id = ?`).bind(a!.id).run();
    expect(await drift()).toEqual(clean);
    await seedDemo();
  });
});
