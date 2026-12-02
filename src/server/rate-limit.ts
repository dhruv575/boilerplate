import type { MiddlewareHandler } from "hono";

import type { AppEnv } from "./env";

/**
 * Per-IP limits on Better Auth's credential endpoints, using Workers Rate Limiting bindings
 * (`ratelimits` in wrangler.jsonc: no setup, counted per Cloudflare location). Runs before the
 * Better Auth handler. Allows the request when the binding is absent (older config, tests) or
 * there is no CF-Connecting-IP (not behind Cloudflare). The 429 body has a `message`, which the
 * sign-in sheet shows as is.
 */
const RULES: { path: string; binding: "SIGN_UP_LIMITER" | "SIGN_IN_LIMITER" }[] = [
  { path: "/api/auth/sign-up/", binding: "SIGN_UP_LIMITER" },
  { path: "/api/auth/sign-in/", binding: "SIGN_IN_LIMITER" },
];

export const authRateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method !== "POST") return next();
  const rule = RULES.find((r) => c.req.path.startsWith(r.path));
  const limiter = rule && (c.env as Partial<Env>)[rule.binding];
  const ip = c.req.header("cf-connecting-ip");
  if (!limiter || !ip) return next();
  const { success } = await limiter.limit({ key: ip });
  if (success) return next();
  return c.json({ code: "RATE_LIMITED", message: "Too many attempts. Wait a minute and try again." }, 429, { "retry-after": "60" });
};
