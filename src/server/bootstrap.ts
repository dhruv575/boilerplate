/**
 * Zero-config start for a fresh deploy (Deploy to Cloudflare button, or `wrangler deploy`
 * on an empty database). authSecret() is Better Auth's signing secret: the BETTER_AUTH_SECRET
 * secret if one is set; otherwise a random one created once and kept in D1 (`app_meta`).
 */

type Overrides = { BETTER_AUTH_SECRET?: string; BETTER_AUTH_URL?: string; PUBLIC_URL?: string };
/** Optional settings. None are required; a fresh deploy sets none of them. */
export const opt = (env: Env, key: keyof Overrides) => (env as unknown as Overrides)[key] || "";

let secret: string | undefined;

export async function authSecret(env: Env): Promise<string> {
  const fromEnv = opt(env, "BETTER_AUTH_SECRET");
  if (fromEnv) return fromEnv;
  if (secret) return secret;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const fresh = btoa(String.fromCharCode(...bytes));
  // INSERT OR IGNORE then read: concurrent first requests all end up with the same value.
  await env.DB.prepare(`INSERT OR IGNORE INTO app_meta (key, value) VALUES ('auth_secret', ?)`).bind(fresh).run();
  const row = await env.DB.prepare(`SELECT value FROM app_meta WHERE key = 'auth_secret'`).first<{ value: string }>();
  secret = row?.value ?? fresh;
  return secret;
}
