import { describe, expect, it } from "bun:test";

import { Hono } from "hono";

import type { AppEnv } from "../src/server/env";
import { authRateLimit } from "../src/server/rate-limit";

/** Fake Workers Rate Limiting binding: `max` calls per key, then blocked. */
const limiter = (max: number) => {
  const seen = new Map<string, number>();
  return {
    limit: async ({ key }: { key: string }) => {
      seen.set(key, (seen.get(key) ?? 0) + 1);
      return { success: seen.get(key)! <= max };
    },
  };
};

function appWith(env: Partial<Env>) {
  const app = new Hono<AppEnv>().basePath("/api");
  app.use("/auth/*", authRateLimit);
  app.all("/auth/*", (c) => c.json({ ok: true }));
  const post = (path: string, ip = "203.0.113.7") => app.request(`/api/auth/${path}`, { method: "POST", headers: { "cf-connecting-ip": ip } }, env as Env);
  return post;
}

describe("auth rate limit", () => {
  it("allows 5 sign-ups per IP, then answers 429 with a message the UI shows", async () => {
    const post = appWith({ SIGN_UP_LIMITER: limiter(5), SIGN_IN_LIMITER: limiter(10) });
    for (let i = 0; i < 5; i++) expect((await post("sign-up/email")).status).toBe(200);
    const res = await post("sign-up/email");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(((await res.json()) as { message: string }).message).toMatch(/Too many attempts/);
    expect((await post("sign-up/email", "198.51.100.1")).status).toBe(200); // other IPs unaffected
  });

  it("limits sign-in at 10 per IP and leaves other auth routes alone", async () => {
    const post = appWith({ SIGN_UP_LIMITER: limiter(5), SIGN_IN_LIMITER: limiter(10) });
    for (let i = 0; i < 10; i++) expect((await post("sign-in/email")).status).toBe(200);
    expect((await post("sign-in/email")).status).toBe(429);
    for (let i = 0; i < 20; i++) expect((await post("sign-out")).status).toBe(200);
  });

  it("allows everything when the binding is absent", async () => {
    const post = appWith({});
    for (let i = 0; i < 20; i++) expect((await post("sign-up/email")).status).toBe(200);
  });
});
