/*
 * Account home, profile editing and avatars.
 *
 *   GET    /api/me/profile             header, stats, completeness
 *   PATCH  /api/me/profile             { name?, handle?, bio? }  (validated, handle unique)
 *   GET    /api/handles/:handle        { available, reason? }
 *   PUT    /api/me/avatar              raw image body (webp/jpeg/png, <= 2 MB) → R2
 *   DELETE /api/me/avatar
 *   GET    /api/avatars/:userId/:ver   public avatar bytes (immutable)
 */
import { Hono } from "hono";

import type { MeProfile } from "../../shared/types";
import { type AppContext, type AppEnv, HttpError, requireUser } from "../env";
import { profileCounts } from "./people";

export const profileRoutes = new Hono<AppEnv>();

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;
const RESERVED = new Set([
  "admin",
  "api",
  "account",
  "me",
  "following",
  "search",
  "settings",
  "welcome",
  "collections",
  "posts",
  "new",
  "support",
  "help",
  "login",
  "signup",
  "about",
  "rss",
  "drafts",
]);
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ["image/webp", "image/jpeg", "image/png"];

export function handleProblem(h: string): string | null {
  if (!HANDLE_RE.test(h)) return "3–20 characters: lowercase letters, numbers or _.";
  if (RESERVED.has(h)) return "That handle is reserved.";
  return null;
}

profileRoutes.get("/me/profile", async (c) => {
  const user = requireUser(c);
  const db = c.env.DB;
  const [row, counts] = await Promise.all([
    db.prepare(`SELECT name, handle, image, bio, createdAt FROM "user" WHERE id = ?`).bind(user.id).first<{
      name: string;
      handle: string | null;
      image: string | null;
      bio: string | null;
      createdAt: string | number;
    }>(),
    profileCounts(db, user.id),
  ]);
  if (!row) throw new HttpError(404, "Account not found.");
  const steps = { photo: !!row.image, bio: !!row.bio, posted: counts.posts >= 1, following: counts.following >= 3 };
  return c.json({
    user: { name: row.name, handle: row.handle, image: row.image, bio: row.bio, joinedAt: new Date(row.createdAt).getTime() },
    counts,
    completeness: { ...steps, done: Object.values(steps).filter(Boolean).length, total: 4 },
  } satisfies MeProfile);
});

profileRoutes.get("/handles/:handle", async (c) => {
  const h = c.req.param("handle").toLowerCase();
  const problem = handleProblem(h);
  if (problem) return c.json({ available: false, reason: problem });
  const viewer = c.get("user");
  const hit = await c.env.DB.prepare(`SELECT id FROM "user" WHERE handle = ?`).bind(h).first<{ id: string }>();
  const available = !hit || hit.id === viewer?.id;
  return c.json({ available, reason: available ? undefined : "That handle is taken." });
});

profileRoutes.patch("/me/profile", async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => ({}))) as { name?: unknown; handle?: unknown; bio?: unknown };
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (body.name !== undefined) {
    const name = String(body.name).trim().replace(/\s+/g, " ");
    if (name.length < 1 || name.length > 50) throw new HttpError(422, "Name must be 1–50 characters.");
    sets.push("name = ?");
    vals.push(name);
  }
  if (body.handle !== undefined) {
    const handle = String(body.handle).trim().toLowerCase().replace(/^@/, "");
    const problem = handleProblem(handle);
    if (problem) throw new HttpError(422, problem);
    const hit = await c.env.DB.prepare(`SELECT id FROM "user" WHERE handle = ?`).bind(handle).first<{ id: string }>();
    if (hit && hit.id !== user.id) throw new HttpError(409, "That handle is taken.");
    sets.push("handle = ?");
    vals.push(handle);
  }
  if (body.bio !== undefined) {
    const bio = body.bio == null ? "" : String(body.bio).trim().replace(/\s+/g, " ");
    if (bio.length > 160) throw new HttpError(422, "Bio must be 160 characters or fewer.");
    sets.push("bio = ?");
    vals.push(bio || null);
  }
  if (!sets.length) throw new HttpError(422, "Nothing to update.");
  sets.push(`"updatedAt" = ?`);
  vals.push(new Date().toISOString());
  try {
    // oxlint-disable-next-line app/no-sql-interpolation -- `sets` holds only fixed `"col" = ?` fragments chosen above; every value is bound.
    await c.env.DB.prepare(`UPDATE "user" SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...vals, user.id)
      .run();
  } catch (err) {
    if (String(err).includes("UNIQUE")) throw new HttpError(409, "That handle is taken.");
    throw err;
  }
  return c.json({ ok: true });
});

/* ---------- Avatars (R2) ---------- */

profileRoutes.put("/me/avatar", async (c) => {
  const user = requireUser(c);
  const { bytes, type } = await readImage(c);
  const prev = await c.env.DB.prepare(`SELECT image FROM "user" WHERE id = ?`).bind(user.id).first<{ image: string | null }>();
  const ver = Date.now().toString(36);
  await c.env.BUCKET.put(`avatars/${user.id}/${ver}`, bytes, { httpMetadata: { contentType: type } });
  const url = `/api/avatars/${user.id}/${ver}`;
  await c.env.DB.prepare(`UPDATE "user" SET image = ?, "updatedAt" = ? WHERE id = ?`).bind(url, new Date().toISOString(), user.id).run();
  const old = prev?.image?.match(/^\/api\/avatars\/[^/]+\/([a-z0-9]+)$/);
  if (old) c.executionCtx.waitUntil(c.env.BUCKET.delete(`avatars/${user.id}/${old[1]}`));
  return c.json({ image: url });
});

profileRoutes.delete("/me/avatar", async (c) => {
  const user = requireUser(c);
  const prev = await c.env.DB.prepare(`SELECT image FROM "user" WHERE id = ?`).bind(user.id).first<{ image: string | null }>();
  await c.env.DB.prepare(`UPDATE "user" SET image = NULL WHERE id = ?`).bind(user.id).run();
  const old = prev?.image?.match(/^\/api\/avatars\/[^/]+\/([a-z0-9]+)$/);
  if (old) c.executionCtx.waitUntil(c.env.BUCKET.delete(`avatars/${user.id}/${old[1]}`));
  return c.json({ image: null });
});

profileRoutes.get("/avatars/:uid/:ver", async (c) => {
  const obj = await c.env.BUCKET.get(`avatars/${c.req.param("uid")}/${c.req.param("ver")}`);
  if (!obj) return c.notFound();
  return new Response(obj.body, {
    headers: { "content-type": obj.httpMetadata?.contentType ?? "image/webp", "cache-control": "public, max-age=31536000, immutable" },
  });
});

/** Read and validate a raw image upload body (avatars, post images). */
export async function readImage(c: AppContext): Promise<{ bytes: ArrayBuffer; type: string }> {
  const type = (c.req.header("content-type") ?? "").split(";")[0].trim();
  if (!AVATAR_TYPES.includes(type)) throw new HttpError(422, "Use a WebP, JPEG or PNG image.");
  const len = Number(c.req.header("content-length") ?? 0);
  if (len > AVATAR_MAX_BYTES) throw new HttpError(422, "Images must be 2 MB or smaller.");
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) throw new HttpError(422, "Empty image.");
  if (bytes.byteLength > AVATAR_MAX_BYTES) throw new HttpError(422, "Images must be 2 MB or smaller.");
  if (!looksLikeImage(new Uint8Array(bytes), type)) throw new HttpError(422, "That file isn't a valid image.");
  return { bytes, type };
}

/** Magic-byte check so arbitrary files can't be served with an image content type. */
export function looksLikeImage(b: Uint8Array, type: string) {
  if (type === "image/png") return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/webp") return String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return false;
}
