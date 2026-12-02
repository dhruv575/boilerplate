import { Hono } from "hono";

import type { SessionUser } from "../shared/types";
import { createAuth, enabledProviders } from "./auth";
import { authSecret } from "./bootstrap";
import { type AppEnv, HttpError } from "./env";
import { authRateLimit } from "./rate-limit";
import { articleRoutes } from "./routes/articles";
import { discoverRoutes } from "./routes/discover";
import { friendRoutes } from "./routes/friends";
import { imageRoutes } from "./routes/images";
import { peopleRoutes } from "./routes/people";
import { parseOnboarding, profileRoutes } from "./routes/profile";
import { publicationRoutes } from "./routes/publications";

export const app = new Hono<AppEnv>().basePath("/api");

// Better Auth owns everything under /api/auth/*; sign-up and sign-in are rate limited per IP first.
app.use("/auth/*", authRateLimit);
app.on(["GET", "POST"], "/auth/*", async (c) => createAuth(c.env, new URL(c.req.url).origin, await authSecret(c.env)).handler(c.req.raw));

// Resolve the session once per request; routes call requireUser() when they need it.
app.use("*", async (c, next) => {
  // No session cookie, no lookup: signed-out requests skip Better Auth's D1 round trips.
  const hasSession = /(^|;\s*)(__Secure-)?better-auth\.session_token=/.test(c.req.header("cookie") ?? "");
  const session = hasSession
    ? await createAuth(c.env, new URL(c.req.url).origin, await authSecret(c.env))
        .api.getSession({ headers: c.req.raw.headers })
        .catch(() => null)
    : null;
  const u = session?.user as
    | (Omit<SessionUser, "image" | "handle" | "onboarding"> & { image?: string | null; handle?: string | null; onboarding?: string | null })
    | undefined;
  c.set(
    "user",
    u ? { id: u.id, name: u.name, email: u.email, image: u.image ?? null, handle: u.handle ?? null, onboarding: parseOnboarding(u.onboarding ?? null) } : null,
  );
  await next();
});

app.get("/health", (c) => c.json({ ok: true }));
app.get("/config", (c) => c.json({ providers: enabledProviders(c.env) }));
app.get("/session", (c) => c.json({ user: c.get("user"), providers: enabledProviders(c.env) }));

app.route("/", discoverRoutes);
app.route("/", peopleRoutes);
app.route("/", profileRoutes);
app.route("/", friendRoutes);
app.route("/articles", articleRoutes);
app.route("/publications", publicationRoutes);
app.route("/img", imageRoutes);

app.notFound((c) => c.json({ error: "Not found." }, 404));
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Something went wrong." }, 500);
});
