import { describe, expect, it } from "bun:test";

import catalog from "../seed/publications.json";
import { authSecret, ensureLibrary } from "../src/server/bootstrap";
import { dispatch, env } from "./harness";
import { call, seedDemo, signUp } from "./helpers";

describe("zero-config deploy", () => {
  it("sign-up and sessions work with no BETTER_AUTH_SECRET set; the generated secret is stable", async () => {
    expect((env as unknown as Record<string, unknown>).BETTER_AUTH_SECRET).toBeUndefined();
    const { cookie } = await signUp();
    const me = await call("/api/me/profile", { headers: { cookie } });
    expect(me.status).toBe(200);
    const a = await authSecret(env);
    const row = await env.DB.prepare(`SELECT value FROM app_meta WHERE key = 'auth_secret'`).first<{ value: string }>();
    expect(row?.value).toBe(a);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });

  it("an empty database loads the bundled catalog, categories interleaved, slugs unique", async () => {
    await env.DB.batch([env.DB.prepare(`DELETE FROM article`), env.DB.prepare(`DELETE FROM publication`)]);
    await ensureLibrary({ ...env, AUTO_SEED: "1" } as Env, { warm: false });
    const { n, slugs } = (await env.DB.prepare(`SELECT count(*) AS n, count(DISTINCT slug) AS slugs FROM publication`).first<{ n: number; slugs: number }>())!;
    expect(n).toBe(new Set(catalog.map((p) => p.url)).size);
    expect(slugs).toBe(n);
    const first = await env.DB.prepare(`SELECT DISTINCT category FROM (SELECT category FROM publication ORDER BY id LIMIT 30)`).all();
    expect(first.results.length).toBeGreaterThan(5);
    // Running again is a no-op.
    await ensureLibrary({ ...env, AUTO_SEED: "1" } as Env, { warm: false });
    expect((await env.DB.prepare(`SELECT count(*) AS n FROM publication`).first<{ n: number }>())?.n).toBe(n);
    await seedDemo();
  });

  it("www. redirects to the bare domain, keeping path and query", async () => {
    const res = await dispatch(new Request("https://www.example.com/search?q=ai"));
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://example.com/search?q=ai");
  });

  it("AUTO_SEED=0 leaves an empty database empty", async () => {
    await env.DB.batch([env.DB.prepare(`DELETE FROM article`), env.DB.prepare(`DELETE FROM publication`)]);
    await ensureLibrary(env, { warm: false });
    expect((await env.DB.prepare(`SELECT count(*) AS n FROM publication`).first<{ n: number }>())?.n).toBe(0);
    await seedDemo();
  });
});
