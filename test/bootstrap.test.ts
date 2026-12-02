import { describe, expect, it } from "bun:test";

import { authSecret } from "../src/server/bootstrap";
import { dispatch, env } from "./harness";
import { call, signUp } from "./helpers";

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

  it("www. redirects to the bare domain, keeping path and query", async () => {
    const res = await dispatch(new Request("https://www.example.com/search?q=ai"));
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://example.com/search?q=ai");
  });
});
