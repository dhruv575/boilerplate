/*
 * SEO data for the server-rendered pages, plus the non-page SEO routes.
 *
 * - metaFor(path) computes a page's title, description, canonical, robots, OG/Twitter card and
 *   JSON-LD from D1. Every page route's loader returns it (src/server/pages.ts) and its `meta`
 *   export renders it (src/shared/page.ts metaTags), so the first HTML has real tags and body.
 * - Hono routes here: /robots.txt, /sitemap.xml (index), /sitemaps/*.xml, /llms.txt, /rss.xml and
 *   /u/:handle/rss.xml (RSS 2.0), /og/* cards.
 *
 * Rules live in .agents/skills/seo/SKILL.md.
 */
import { Hono } from "hono";

import { renderMarkdown } from "../shared/markdown";
import { DEFAULT_DESCRIPTION, type PageMeta, SITE, TAGLINE } from "../shared/page";
import { opt } from "./bootstrap";
import { clip, coverUrl, excerpt, PUBLISHED } from "./db";
import type { AppEnv } from "./env";
import { og } from "./og";

export const seo = new Hono<AppEnv>();
seo.route("/", og);

/* ---------------- helpers ---------------- */

export const SITEMAP_PAGE = 5000; // well under the 50,000-URL / 50 MB protocol limits

export const origin = (c: { env: Env; req: { url: string } }) => (opt(c.env, "PUBLIC_URL") || new URL(c.req.url).origin).replace(/\/$/, "");

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** JSON-LD inside <script>: escape `<` so "</script>" in data can't break out. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
const iso = (ms: number) => new Date(ms).toISOString();

/** A page's SEO before URLs are made absolute (see toPageMeta). */
export interface RouteMeta {
  status: 200 | 404;
  title: string;
  description: string;
  path: string | null; // canonical path; null = no canonical (noindex pages)
  index: boolean;
  type?: "website" | "article" | "profile";
  image?: string | null; // absolute or root-relative
  imageAlt?: string;
  publishedAt?: number;
  jsonLd?: unknown[];
  rss?: string; // root-relative
}

export function toPageMeta(m: RouteMeta, base: string): PageMeta {
  const abs = (u: string) => (u.startsWith("http") ? u : base + u);
  const image = m.image || "/og.jpg";
  return {
    status: m.status,
    title: m.title,
    description: m.description,
    canonical: m.path != null ? abs(m.path) : null,
    index: m.index,
    type: m.type,
    image: abs(image),
    imageAlt: m.imageAlt,
    // The default card and every /og/ card are 1200x630.
    card: image.startsWith("/og/") ? "png" : image === "/og.jpg" ? "jpg" : undefined,
    publishedAt: m.publishedAt,
    jsonLd: m.jsonLd,
    ...(m.rss ? { rss: abs(m.rss) } : {}),
  };
}

const crumbs = (base: string, items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: base + path })),
});

/* ---------------- indexability rules (shared with sitemap) ---------------- */

/*
 * Principle: index pages with real content; noindex thin ones, and never put a noindexed URL
 * in the sitemap.
 */
/** Posts: published. */
export const POST_INDEXABLE = PUBLISHED;
/** Profiles: at least one published post. */
export const USER_INDEXABLE = `u.handle IS NOT NULL AND EXISTS (SELECT 1 FROM post p WHERE p.user_id = u.id AND ${PUBLISHED})`;

/* ---------------- per-route metadata ---------------- */

const notFound = (what: string): RouteMeta => ({
  status: 404,
  title: `${what} not found | ${SITE}`,
  description: DEFAULT_DESCRIPTION,
  path: null,
  index: false,
});

const privatePage = (title: string): RouteMeta => ({ status: 200, title: `${title} | ${SITE}`, description: DEFAULT_DESCRIPTION, path: null, index: false });

const PRIVATE: Record<string, string> = { search: "Search", new: "New post", account: "Your account", me: "Your posts" };

export async function metaFor(path: string, db: D1Database, base: string): Promise<RouteMeta> {
  const seg = path
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });

  if (seg.length === 0) {
    return {
      status: 200,
      title: `${SITE} | ${TAGLINE}`,
      description: DEFAULT_DESCRIPTION,
      path: "/",
      index: true,
      rss: "/rss.xml",
      jsonLd: [
        { "@context": "https://schema.org", "@type": "WebSite", name: SITE, url: `${base}/` },
        { "@context": "https://schema.org", "@type": "Organization", name: SITE, url: `${base}/`, logo: `${base}/favicon.svg` },
      ],
    };
  }

  const [head, id] = seg;
  if (head in PRIVATE && (seg.length === 1 || head === "account")) return privatePage(PRIVATE[head]!);
  if (seg.length === 3 && head === "u" && (seg[2] === "followers" || seg[2] === "following"))
    return privatePage(seg[2] === "followers" ? "Followers" : "Following");
  if (seg.length === 3 && head === "p" && seg[2] === "edit") return privatePage("Edit post");

  if (head === "p" && id && seg.length === 2) {
    if (!/^\d+$/.test(id)) return notFound("Post");
    const p = await db
      .prepare(
        `SELECT p.id, p.title, p.subtitle, substr(p.body, 1, 1000) AS body, p.cover_key, p.status, p.published_at, p.updated_at, p.reading_minutes,
                u.name AS author, u.handle
         FROM post p JOIN "user" u ON u.id = p.user_id WHERE p.id = ?`,
      )
      .bind(Number(id))
      .first<{
        id: number;
        title: string;
        subtitle: string;
        body: string;
        cover_key: string | null;
        status: string;
        published_at: number | null;
        updated_at: number;
        reading_minutes: number;
        author: string;
        handle: string | null;
      }>();
    if (!p) return notFound("Post");
    // Drafts and scheduled posts: the API shows them to their author only; never indexed.
    if (p.status !== "published") return privatePage(p.title);
    const description = clip(p.subtitle || excerpt(p.body, 160) || `${p.title}, by ${p.author}.`, 160);
    const path = `/p/${p.id}`;
    const image = coverUrl(p.cover_key);
    const published = p.published_at ?? p.updated_at;
    return {
      status: 200,
      title: `${p.title} | ${p.author} | ${SITE}`,
      description,
      path,
      index: true,
      type: "article",
      image: `/og/p/${p.id}.png`,
      imageAlt: `${p.title}, by ${p.author}, ${p.reading_minutes} min read`,
      publishedAt: published,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: clip(p.title, 110),
          description,
          url: base + path,
          mainEntityOfPage: base + path,
          datePublished: iso(published),
          dateModified: iso(p.updated_at),
          ...(image ? { image: [base + image] } : {}),
          author: { "@type": "Person", name: p.author, ...(p.handle ? { url: `${base}/u/${p.handle}` } : {}) },
        },
        crumbs(base, [[SITE, "/"], ...(p.handle ? ([[p.author, `/u/${p.handle}`]] as [string, string][]) : []), [p.title, path]]),
      ],
    };
  }

  if (head === "u" && id && seg.length === 2) {
    const u = await db
      .prepare(`SELECT u.id, u.name, u.handle, u.bio, (${USER_INDEXABLE}) AS ok FROM "user" u WHERE u.handle = ?`)
      .bind(id.toLowerCase())
      .first<{ id: string; name: string; handle: string; bio: string | null; ok: number }>();
    if (!u) return notFound("Person");
    const path = `/u/${u.handle}`;
    // Only public profile fields (name, handle, bio). Never email.
    return {
      status: 200,
      title: `${u.name} (@${u.handle}) | ${SITE}`,
      description: clip(u.bio || `Posts by ${u.name} on ${SITE}.`, 160),
      path,
      index: !!u.ok,
      type: "profile",
      rss: `/u/${u.handle}/rss.xml`,
      image: `/og/u/${u.handle}.png`,
      imageAlt: `${u.name} (@${u.handle}) on ${SITE}`,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: base + path,
          mainEntity: { "@type": "Person", name: u.name, alternateName: `@${u.handle}`, url: base + path },
        },
      ],
    };
  }

  return notFound("Page");
}

/* ---------------- robots, llms.txt, sitemaps ---------------- */

/**
 * AI crawler policy is a per-project choice. The template allows all crawlers, AI training
 * and retrieval included. To opt out, list user agents here;
 * each gets `Disallow: /`.
 */
export const BLOCKED_BOTS: string[] = [];

export function robotsTxt(base: string) {
  return [
    `# ${SITE}: published posts, author pages and RSS feeds are public.`,
    "User-agent: *",
    "Allow: /",
    "Allow: /api/posts/*/cover/",
    "Allow: /api/avatars/",
    "Disallow: /api/",
    "Disallow: /search",
    "Disallow: /new",
    "Disallow: /me",
    "Disallow: /account",
    "",
    "# All crawlers, including AI training and retrieval bots, follow the rules above.",
    ...(BLOCKED_BOTS.length ? ["", ...BLOCKED_BOTS.map((b) => `User-agent: ${b}`), "Disallow: /"] : []),
    "",
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

const xml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
const urlset = (urls: { loc: string; lastmod?: number }[]) =>
  xml(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${iso(u.lastmod)}</lastmod>` : ""}</url>`)
      .join("\n")}\n</urlset>`,
  );
const unavailable = () => new Response("Sitemap temporarily unavailable", { status: 503, headers: { "retry-after": "300", "cache-control": "no-store" } });

seo.get("/robots.txt", (c) => c.text(robotsTxt(origin(c)), 200, { "cache-control": "public, max-age=3600" }));

seo.get("/llms.txt", (c) => {
  const base = origin(c);
  return c.text(
    [
      `# ${SITE}`,
      "",
      `> ${DEFAULT_DESCRIPTION}`,
      "",
      "Post pages show a long-form post with its likes and comments. Author pages list their published posts.",
      "AI crawlers (training and retrieval) are welcome on all public pages; private routes are disallowed in robots.txt.",
      "",
      "## Browse",
      `- [Discover](${base}/)`,
      "",
      "## Machine-readable",
      `- [Sitemap](${base}/sitemap.xml)`,
      `- [RSS](${base}/rss.xml)`,
      `- [robots.txt](${base}/robots.txt)`,
      "",
    ].join("\n"),
    200,
    { "cache-control": "public, max-age=3600" },
  );
});

/**
 * Paged sitemap families. Every family has the same indexability rule as its page's
 * robots tag, so a noindexed URL never appears here. Files hold at most SITEMAP_PAGE URLs;
 * the index lists every page, so nothing is silently dropped.
 */
const FAMILIES: Record<string, { count: string; page: string; loc: (r: Record<string, unknown>, base: string) => string; lastmod: string }> = {
  posts: {
    count: `SELECT COUNT(*) AS n FROM post p WHERE ${POST_INDEXABLE}`,
    // oxlint-disable-next-line app/no-offset-pagination -- sitemap pages walk the indexable set (optimizing-queries exception); the protocol needs page N.
    page: `SELECT p.id AS k, p.updated_at AS last FROM post p WHERE ${POST_INDEXABLE} ORDER BY p.id LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/p/${r.k}`,
    lastmod: "last",
  },
  users: {
    count: `SELECT COUNT(*) AS n FROM "user" u WHERE ${USER_INDEXABLE}`,
    // oxlint-disable-next-line app/no-offset-pagination -- sitemap pages walk the indexable set (optimizing-queries exception); the protocol needs page N.
    page: `SELECT u.handle AS k, (SELECT MAX(p.published_at) FROM post p WHERE p.user_id = u.id AND ${PUBLISHED}) AS last FROM "user" u WHERE ${USER_INDEXABLE} ORDER BY u.handle LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/u/${r.k}`,
    lastmod: "last",
  },
};

seo.get("/sitemap.xml", async (c) => {
  const base = origin(c);
  try {
    const files = ["static"];
    const families = Object.entries(FAMILIES);
    const counts = await Promise.all(families.map(([, f]) => c.env.DB.prepare(f.count).first<{ n: number }>()));
    families.forEach(([name], j) => {
      const n = counts[j]?.n ?? 0;
      for (let i = 1; i <= Math.ceil(n / SITEMAP_PAGE); i++) files.push(`${name}-${i}`);
    });
    if (files.length > 50_000) throw new Error("sitemap index over 50,000 files");
    return xml(
      `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files
        .map((f) => `  <sitemap><loc>${base}/sitemaps/${f}.xml</loc></sitemap>`)
        .join("\n")}\n</sitemapindex>`,
    );
  } catch (err) {
    console.error("sitemap index", err);
    return unavailable(); // never an empty 200
  }
});

seo.get("/sitemaps/:file{[a-z0-9-]+.xml}", async (c) => {
  const base = origin(c);
  const file = c.req.param("file").replace(/\.xml$/, "");
  const db = c.env.DB;
  try {
    if (file === "static") {
      return urlset([{ loc: `${base}/` }]);
    }
    const m = /^([a-z]+)-(\d+)$/.exec(file);
    const fam = m && FAMILIES[m[1]];
    const page = m ? Number(m[2]) : 0;
    if (!fam || page < 1) return c.notFound();
    const r = await db
      .prepare(fam.page)
      .bind(SITEMAP_PAGE, (page - 1) * SITEMAP_PAGE)
      .all<Record<string, unknown>>();
    if (!r.results.length) return c.notFound();
    return urlset(r.results.map((row) => ({ loc: fam.loc(row, base), lastmod: (row[fam.lastmod] as number | null) ?? undefined })));
  } catch (err) {
    console.error("sitemap", file, err);
    return unavailable();
  }
});

/* ---------------- RSS ---------------- */

const RSS_ITEMS = 20;

async function rss(c: { env: Env; req: { url: string } }, handle: string | null) {
  const base = origin(c);
  const db = c.env.DB;
  let who: { id: string; name: string; handle: string; bio: string | null } | null = null;
  if (handle) {
    who = await db.prepare(`SELECT id, name, handle, bio FROM "user" WHERE handle = ?`).bind(handle.toLowerCase()).first();
    if (!who) return new Response("Not found", { status: 404 });
  }
  const sql = `SELECT p.id, p.title, p.subtitle, p.body, p.published_at, u.name AS author FROM post p JOIN "user" u ON u.id = p.user_id`;
  const q = who
    ? db.prepare(`${sql} WHERE p.user_id = ?1 AND ${PUBLISHED} ORDER BY p.published_at DESC LIMIT ?2`).bind(who.id, RSS_ITEMS)
    : db.prepare(`${sql} WHERE ${PUBLISHED} ORDER BY p.published_at DESC LIMIT ?1`).bind(RSS_ITEMS);
  const { results } = await q.all<{ id: number; title: string; subtitle: string; body: string; published_at: number; author: string }>();
  const title = who ? `${who.name} on ${SITE}` : SITE;
  const link = who ? `${base}/u/${who.handle}` : `${base}/`;
  const self = who ? `${base}/u/${who.handle}/rss.xml` : `${base}/rss.xml`;
  const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
  const items = results
    .map(
      (p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${base}/p/${p.id}</link>
      <guid isPermaLink="true">${base}/p/${p.id}</guid>
      <pubDate>${new Date(p.published_at).toUTCString()}</pubDate>
      <dc:creator>${esc(p.author)}</dc:creator>
      <description>${esc(p.subtitle || excerpt(p.body, 300))}</description>
      <content:encoded>${cdata(renderMarkdown(p.body))}</content:encoded>
    </item>`,
    )
    .join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${esc(title)}</title>
    <link>${esc(link)}</link>
    <description>${esc(who?.bio || DEFAULT_DESCRIPTION)}</description>
    <language>en</language>
    <atom:link href="${esc(self)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=600" } });
}

seo.get("/rss.xml", (c) => rss(c, null));
seo.get("/u/:handle/rss.xml", (c) => rss(c, c.req.param("handle")));
