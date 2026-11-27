import { Hono } from "hono";
import type { ProfileData, ShelfStatus, ShelvesData } from "../../shared/types";
import { SHELF_STATUSES } from "../../shared/types";
import { articles, shelfCounts } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";

export const peopleRoutes = new Hono<AppEnv>();

peopleRoutes.get("/me/shelves", async (c) => {
  const user = requireUser(c);
  const raw = c.req.query("status") ?? "want";
  if (!SHELF_STATUSES.includes(raw as ShelfStatus)) throw new HttpError(422, "Unknown shelf.");
  const [counts, items] = await Promise.all([
    shelfCounts(c.env.DB, user.id),
    articles(c.env.DB, user.id, `WHERE s.status = ?2 ORDER BY s.updated_at DESC LIMIT 200`, raw),
  ]);
  return c.json({ counts, items } satisfies ShelvesData);
});

peopleRoutes.get("/me/following", async (c) => {
  const user = requireUser(c);
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.slug, p.name, p.category, p.image FROM follow f JOIN publication p ON p.id = f.publication_id
     WHERE f.user_id = ? ORDER BY p.name`,
  )
    .bind(user.id)
    .all();
  return c.json({ publications: results });
});

peopleRoutes.get("/users/:handle", async (c) => {
  const viewer = c.get("user");
  const u = await c.env.DB.prepare(`SELECT id, name, handle, image, createdAt FROM "user" WHERE handle = ?`)
    .bind(c.req.param("handle").toLowerCase())
    .first<{ id: string; name: string; handle: string; image: string | null; createdAt: string | number }>();
  if (!u) throw new HttpError(404, "Reader not found.");
  const tail = (status: ShelfStatus) =>
    `JOIN shelf us ON us.article_id = a.id AND us.user_id = ?2 AND us.status = '${status}'
     ORDER BY us.updated_at DESC LIMIT 60`;
  const [counts, ratings, read, want] = await Promise.all([
    shelfCounts(c.env.DB, u.id),
    c.env.DB.prepare(`SELECT count(*) AS n FROM rating WHERE user_id = ?`).bind(u.id).first<{ n: number }>(),
    articles(c.env.DB, viewer?.id, tail("read"), u.id),
    articles(c.env.DB, viewer?.id, tail("want"), u.id),
  ]);
  // Show the profile owner's stars on their public read shelf.
  const { results: theirStars } = await c.env.DB.prepare(`SELECT article_id, stars FROM rating WHERE user_id = ?`)
    .bind(u.id)
    .all<{ article_id: number; stars: number }>();
  const starMap = new Map(theirStars.map((r) => [r.article_id, r.stars]));
  const data: ProfileData = {
    user: { name: u.name, handle: u.handle, image: u.image, joinedAt: new Date(u.createdAt).getTime() },
    counts: { ...counts, ratings: ratings?.n ?? 0 },
    read: read.map((a) => ({ ...a, myStars: starMap.get(a.id) ?? null })),
    want,
  };
  return c.json(data);
});
