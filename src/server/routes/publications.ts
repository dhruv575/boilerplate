import { Hono } from "hono";
import type { Publication } from "../../shared/types";
import { CATEGORIES } from "../../shared/types";
import { articles } from "../db";
import { type AppEnv, HttpError, requireUser } from "../env";
import { fetchFeed, normalizePublicationUrl, slugFromUrl, storeItems } from "../feeds";

export const publicationRoutes = new Hono<AppEnv>();

interface PubFull {
  id: number;
  slug: string;
  name: string;
  author: string | null;
  description: string | null;
  url: string;
  category: string;
  image: string | null;
  last_polled_at: number | null;
}

async function loadPublication(db: D1Database, slug: string, userId?: string): Promise<Publication> {
  const p = await db
    .prepare(
      `SELECT p.*,
         (SELECT count(*) FROM article a WHERE a.publication_id = p.id) AS article_count,
         (SELECT count(*) FROM rating r JOIN article a ON a.id = r.article_id WHERE a.publication_id = p.id) AS rating_count,
         EXISTS (SELECT 1 FROM follow f WHERE f.publication_id = p.id AND f.user_id = ?2) AS following
       FROM publication p WHERE p.slug = ?1`,
    )
    .bind(slug, userId ?? "")
    .first<PubFull & { article_count: number; rating_count: number; following: number }>();
  if (!p) throw new HttpError(404, "Publication not found.");
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    author: p.author,
    description: p.description,
    url: p.url,
    category: p.category,
    image: p.image,
    articleCount: p.article_count,
    ratingCount: p.rating_count,
    following: Boolean(p.following),
    lastPolledAt: p.last_polled_at,
  };
}

publicationRoutes.get("/", async (c) => {
  const category = c.req.query("category");
  const stmt = category
    ? c.env.DB.prepare(`SELECT id, slug, name, category, image FROM publication WHERE category = ? ORDER BY name`).bind(category)
    : c.env.DB.prepare(`SELECT id, slug, name, category, image FROM publication ORDER BY name LIMIT 500`);
  const { results } = await stmt.all();
  return c.json({ publications: results });
});

publicationRoutes.get("/:slug", async (c) => {
  const user = c.get("user");
  const publication = await loadPublication(c.env.DB, c.req.param("slug"), user?.id);
  const posts = await articles(c.env.DB, user?.id, `WHERE a.publication_id = ?2 ORDER BY a.published_at DESC LIMIT 50`, publication.id);
  return c.json({ publication, articles: posts });
});

publicationRoutes.put("/:slug/follow", async (c) => {
  const user = requireUser(c);
  const pub = await loadPublication(c.env.DB, c.req.param("slug"));
  await c.env.DB.prepare(`INSERT OR IGNORE INTO follow (user_id, publication_id, created_at) VALUES (?, ?, ?)`).bind(user.id, pub.id, Date.now()).run();
  return c.json({ following: true });
});

publicationRoutes.delete("/:slug/follow", async (c) => {
  const user = requireUser(c);
  const pub = await loadPublication(c.env.DB, c.req.param("slug"));
  await c.env.DB.prepare(`DELETE FROM follow WHERE user_id = ? AND publication_id = ?`).bind(user.id, pub.id).run();
  return c.json({ following: false });
});

/** Add a publication by pasting its URL. Reads only the official RSS feed. */
publicationRoutes.post("/", async (c) => {
  const user = requireUser(c);
  const body = (await c.req.json().catch(() => null)) as { url?: unknown; category?: unknown } | null;
  const url = typeof body?.url === "string" ? normalizePublicationUrl(body.url) : null;
  if (!url) throw new HttpError(422, "Paste a Substack URL, like https://example.substack.com.");
  const category = typeof body?.category === "string" && (CATEGORIES as readonly string[]).includes(body.category) ? body.category : "Culture";

  const existing = await c.env.DB.prepare(`SELECT slug FROM publication WHERE url = ?`).bind(url).first<{ slug: string }>();
  if (existing) return c.json({ slug: existing.slug, added: 0, existed: true });

  let feed: Awaited<ReturnType<typeof fetchFeed>>;
  try {
    feed = await fetchFeed(url);
  } catch {
    throw new HttpError(422, "We couldn't read a feed at that address. Check the URL and try again.");
  }
  let slug = slugFromUrl(url);
  if (await c.env.DB.prepare(`SELECT 1 FROM publication WHERE slug = ?`).bind(slug).first()) {
    slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO publication (slug, name, author, description, url, category, image, last_polled_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(slug, feed.title ?? slug, feed.author, feed.description, url, category, feed.image, Date.now())
    .first<{ id: number }>();
  const added = await storeItems(c.env.DB, row!.id, feed.items);
  await c.env.DB.prepare(`INSERT OR IGNORE INTO follow (user_id, publication_id, created_at) VALUES (?, ?, ?)`).bind(user.id, row!.id, Date.now()).run();
  return c.json({ slug, added, existed: false }, 201);
});
