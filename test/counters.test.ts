import { describe, expect, it } from "bun:test";

import { env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

/** The trigger-maintained counters (migrations/0002_app.sql) must equal the live counts. */
async function drift() {
  const r = await env.DB.prepare(
    `SELECT count(*) AS n FROM post p
     WHERE p.like_count != (SELECT count(*) FROM post_like l WHERE l.post_id = p.id)
        OR p.comment_count != (SELECT count(*) FROM comment c WHERE c.post_id = p.id)`,
  ).first<{ n: number }>();
  return r?.n ?? 0;
}

describe("denormalized counters", () => {
  it("match the live tables after seeding, liking, unliking, commenting and deleting", async () => {
    await seedDemo();
    expect(await drift()).toBe(0);
    const { cookie } = await signUp();
    const id = (await env.DB.prepare(`SELECT id FROM post WHERE status = 'published' LIMIT 1`).first<{ id: number }>())!.id;
    await call(`/api/posts/${id}/like`, { method: "PUT", cookie });
    await call(`/api/posts/${id}/comments`, { method: "POST", cookie, json: { body: "Hi" } });
    expect(await drift()).toBe(0);
    await call(`/api/posts/${id}/like`, { method: "DELETE", cookie });
    expect(await drift()).toBe(0);
    await env.DB.prepare(`DELETE FROM "user" WHERE id = 'u_maya'`).run(); // cascades to her likes and comments
    expect(await drift()).toBe(0);
    await seedDemo();
  });
});
