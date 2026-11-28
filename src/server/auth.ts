import { betterAuth } from "better-auth";

import { opt } from "./bootstrap";
import { handleProblem } from "./routes/profile";

/**
 * Better Auth for this binding/origin/secret, built once per isolate. Building it per request
 * made Better Auth re-introspect the D1 schema (sqlite_master + table_info for every table,
 * ~25 statements) on every API call; see docs/audit/queries.md.
 */
const cache = new WeakMap<D1Database, Map<string, Auth>>();
export function createAuth(env: Env, baseURL: string, secret: string): Auth {
  let byKey = cache.get(env.DB);
  if (!byKey) {
    byKey = new Map();
    cache.set(env.DB, byKey);
  }
  const key = `${baseURL}
${secret}
${env.GITHUB_CLIENT_ID ?? ""}`;
  let auth = byKey.get(key);
  if (!auth) {
    auth = buildAuth(env, baseURL, secret);
    byKey.set(key, auth);
  }
  return auth;
}

/**
 * D1 is passed directly: Better Auth detects the binding and uses its built-in D1 dialect.
 */
function buildAuth(env: Env, baseURL: string, secret: string) {
  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    socialProviders.github = { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET };
  }
  // Add more providers later (Google, Apple, …): see https://www.better-auth.com/docs/authentication

  return betterAuth({
    appName: "Stxcks",
    database: env.DB,
    // No config needed: the secret comes from bootstrap.authSecret(), the URL from the request.
    secret,
    baseURL: opt(env, "BETTER_AUTH_URL") || baseURL,
    basePath: "/api/auth",
    trustedOrigins: opt(env, "BETTER_AUTH_URL") ? [opt(env, "BETTER_AUTH_URL")] : undefined,
    // Zero-setup default. Password reset needs an email sender (Resend, SES, …): add
    // `sendResetPassword` here when you have one.
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    // Session read from a signed cookie for 5 minutes instead of D1 on every request
    // (Better Auth otherwise spends ~25 statements per signed-in API call).
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
    socialProviders,
    user: {
      additionalFields: {
        handle: { type: "string", required: false, input: false },
        bio: { type: "string", required: false, input: false },
        onboarding: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              handle: await uniqueHandle(env.DB, user.name || user.email),
              // New accounts start the onboarding flow (/welcome); it can be skipped.
              onboarding: JSON.stringify({ step: 1, categories: [], done: false }),
            },
          }),
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof buildAuth>;

export function enabledProviders(env: Env) {
  return {
    github: Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET),
    email: true,
  };
}

export async function uniqueHandle(db: D1Database, source: string) {
  const base =
    source
      .split("@")[0]
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 16) || "reader";
  // Same rules as profile edits (3–20 chars, not reserved), so generated handles are valid as-is.
  const safe = base.length < 3 || handleProblem(base) ? `${base}reader`.slice(0, 16) : base;
  let handle = safe;
  for (let i = 2; i < 50; i++) {
    // oxlint-disable-next-line stxcks/no-query-in-loop -- sign-up only; almost always the first probe wins (indexed point lookup).
    const hit = await db.prepare(`SELECT 1 FROM "user" WHERE handle = ?`).bind(handle).first();
    if (!hit) return handle;
    handle = `${safe}${i}`;
  }
  return `${safe}${crypto.randomUUID().slice(0, 4)}`;
}
