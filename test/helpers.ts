import { env } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { demoSql } from "../seed/demo-data.mjs";

export const BASE = "http://localhost";

export function call(path: string, init: RequestInit & { json?: unknown; cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.json !== undefined) headers.set("content-type", "application/json");
  if (init.cookie) headers.set("cookie", init.cookie);
  headers.set("origin", BASE);
  return exports.default.fetch(
    new Request(`${BASE}${path}`, {
      ...init,
      headers,
      body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
    }),
  );
}

export async function seedDemo() {
  const statements = demoSql(Date.now())
    .split("\n")
    .filter(Boolean)
    .map((sql) => env.DB.prepare(sql));
  await env.DB.batch(statements);
}

/** Sign up a fresh email/password user and return the session cookie. */
export async function signUp(email = `t${crypto.randomUUID().slice(0, 8)}@example.com`, name = "Test Reader") {
  const res = await call("/api/auth/sign-up/email", { method: "POST", json: { email, password: "password123", name } });
  if (!res.ok) throw new Error(`sign-up failed: ${res.status} ${await res.text()}`);
  const cookie = res.headers
    .getSetCookie()
    .map((c: string) => c.split(";")[0])
    .join("; ");
  return { cookie, email };
}
