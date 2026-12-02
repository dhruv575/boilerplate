/*
 * SEO for an SPA on Workers. Crawlers get real tags without running client JS:
 *
 * - HTML routes (/, /p/:id, /u/:handle, /l/:id, private pages) are served by
 *   the Worker first (wrangler.jsonc run_worker_first). We fetch index.html from ASSETS
 *   and HTMLRewriter injects title, description, canonical, robots, OG/Twitter, JSON-LD,
 *   and a small server-rendered body (h1, text, links) into #root that React replaces.
 * - /robots.txt, /sitemap.xml (index), /sitemaps/*.xml, /llms.txt.
 *
 * Rules live in .agents/skills/seo/SKILL.md. Every injected value is escaped here.
 */
import { Hono } from "hono";

import { opt } from "./bootstrap";
import { excerpt, imageUrl } from "./db";
import type { AppEnv } from "./env";
import { og } from "./og";

export const seo = new Hono<AppEnv>();
seo.route("/", og);

/* ---------------- helpers ---------------- */

// Rename in CUSTOMIZE.md phase 3 (keep src/client/components/Seo.tsx in sync).
export const SITE = "Starter";
export const TAGLINE = "Share what you make";
export const DEFAULT_DESCRIPTION = "Post what you make, rate what others share, and keep the best in collections.";
export const SITEMAP_PAGE = 5000; // well under the 50,000-URL / 50 MB protocol limits

export const origin = (c: { env: Env; req: { url: string } }) => (opt(c.env, "PUBLIC_URL") || new URL(c.req.url).origin).replace(/\/$/, "");

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** JSON-LD inside <script>: escape `<` so "</script>" in data can't break out. */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const iso = (ms: number) => new Date(ms).toISOString();

export interface PageMeta {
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
  body?: string; // trusted HTML built with esc()
}

export function headTags(m: PageMeta, base: string): string {
  const abs = (u: string) => (u.startsWith("http") ? u : base + u);
  const canonical = m.path != null ? abs(m.path) : null;
  const image = abs(m.image || "/og.jpg");
  const t: string[] = [
    `<meta name="description" content="${esc(m.description)}" data-ssr>`,
    `<meta name="robots" content="${m.index ? "index, follow, max-image-preview:large, max-snippet:-1" : "noindex, follow"}" data-ssr>`,
  ];
  if (canonical) t.push(`<link rel="canonical" href="${esc(canonical)}" data-ssr>`);
  t.push(
    `<meta property="og:site_name" content="${SITE}">`,
    `<meta property="og:type" content="${m.type ?? "website"}">`,
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.description)}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:alt" content="${esc(m.imageAlt ?? m.title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  );
  // The default card and every /og/ card are 1200x630.
  if (!m.image || m.image.startsWith("/og/")) t.push(`<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`);
  if (m.image?.startsWith("/og/")) t.push(`<meta property="og:image:type" content="image/png">`);
  t.push(`<meta name="twitter:image" content="${esc(image)}">`, `<meta name="twitter:image:alt" content="${esc(m.imageAlt ?? m.title)}">`);
  if (canonical) t.push(`<meta property="og:url" content="${esc(canonical)}">`);
  if (m.publishedAt) t.push(`<meta property="article:published_time" content="${iso(m.publishedAt)}">`);
  for (const d of m.jsonLd ?? []) t.push(`<script type="application/ld+json">${jsonLd(d)}</script>`);
  return t.join("\n    ");
}

const crumbs = (base: string, items: [string, string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: base + path })),
});

const link = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;

/* ---------------- indexability rules (shared with sitemap) ---------------- */

/*
 * Principle: index pages with real content; noindex thin ones, and never put a noindexed URL
 * in the sitemap.
 */
/** Posts: at least 80 characters of body, or at least one rating. */
export const POST_INDEXABLE = `(length(p.body) >= 80 OR p.rating_count > 0)`;
/** Profiles: at least one post. */
export const USER_INDEXABLE = `u.handle IS NOT NULL AND EXISTS (SELECT 1 FROM post p WHERE p.user_id = u.id)`;
/** Collections: at least 3 posts. */
export const COLLECTION_INDEXABLE = `c.item_count >= 3`;

/* ---------------- per-route metadata ---------------- */

const notFound = (what: string): PageMeta => ({
  status: 404,
  title: `${what} not found | ${SITE}`,
  description: DEFAULT_DESCRIPTION,
  path: null,
  index: false,
});

const privatePage = (title: string): PageMeta => ({ status: 200, title: `${title} | ${SITE}`, description: DEFAULT_DESCRIPTION, path: null, index: false });

const PRIVATE: Record<string, string> = { search: "Search", new: "New post", account: "Your account", me: "You" };

export async function metaFor(path: string, db: D1Database, base: string): Promise<PageMeta> {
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
    const latest = await db
      .prepare(`SELECT p.id, p.title FROM post p WHERE ${POST_INDEXABLE} ORDER BY p.created_at DESC LIMIT 10`)
      .all<{ id: number; title: string }>();
    return {
      status: 200,
      title: `${SITE} | ${TAGLINE}`,
      description: DEFAULT_DESCRIPTION,
      path: "/",
      index: true,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "WebSite", name: SITE, url: `${base}/` },
        { "@context": "https://schema.org", "@type": "Organization", name: SITE, url: `${base}/`, logo: `${base}/favicon.svg` },
      ],
      body: `<h1>${SITE}</h1><p>${esc(DEFAULT_DESCRIPTION)}</p><ul>${latest.results.map((r) => `<li>${link(`/p/${r.id}`, r.title)}</li>`).join("")}</ul>`,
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
        `SELECT p.id, p.title, p.body, p.image_key, p.created_at, p.updated_at, u.name AS author, u.handle,
                p.rating_count AS n, CASE WHEN p.rating_count > 0 THEN p.rating_sum * 1.0 / p.rating_count END AS avg,
                ${POST_INDEXABLE} AS ok
         FROM post p JOIN "user" u ON u.id = p.user_id WHERE p.id = ?`,
      )
      .bind(Number(id))
      .first<{
        id: number;
        title: string;
        body: string;
        image_key: string | null;
        created_at: number;
        updated_at: number;
        author: string;
        handle: string | null;
        n: number;
        avg: number | null;
        ok: number;
      }>();
    if (!p) return notFound("Post");
    const rated = p.n > 0 ? ` Rated ${p.avg!.toFixed(1)}/5 by ${p.n} ${p.n === 1 ? "person" : "people"}.` : "";
    const description = clip(`${excerpt(p.body, 140) || `${p.title}, by ${p.author}.`}${rated}`, 160);
    const path = `/p/${p.id}`;
    const image = imageUrl(p.image_key);
    return {
      status: 200,
      title: `${p.title} | ${p.author} | ${SITE}`,
      description,
      path,
      index: !!p.ok,
      type: "article",
      image: `/og/p/${p.id}.png`,
      imageAlt: `${p.title}, by ${p.author}${p.n > 0 ? `, rated ${p.avg!.toFixed(1)}/5` : ""}`,
      publishedAt: p.created_at,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: clip(p.title, 110),
          description,
          url: base + path,
          mainEntityOfPage: base + path,
          datePublished: iso(p.created_at),
          dateModified: iso(p.updated_at),
          ...(image ? { image: [base + image] } : {}),
          author: { "@type": "Person", name: p.author, ...(p.handle ? { url: `${base}/u/${p.handle}` } : {}) },
          ...(p.n > 0
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(p.avg!.toFixed(2)), ratingCount: p.n, bestRating: 5, worstRating: 1 } }
            : {}),
        },
        crumbs(base, [[SITE, "/"], ...(p.handle ? ([[p.author, `/u/${p.handle}`]] as [string, string][]) : []), [p.title, path]]),
      ],
      body: `<article><p>${p.handle ? link(`/u/${p.handle}`, p.author) : esc(p.author)}</p><h1>${esc(p.title)}</h1><p>${esc(excerpt(p.body, 300))}</p></article>`,
    };
  }

  if (head === "l" && id && seg.length === 2) {
    if (!/^\d+$/.test(id)) return notFound("Collection");
    const col = await db
      .prepare(
        `SELECT c.id, c.name, c.item_count AS n, u.name AS owner, u.handle, ${COLLECTION_INDEXABLE} AS ok
         FROM collection c JOIN "user" u ON u.id = c.user_id WHERE c.id = ?`,
      )
      .bind(Number(id))
      .first<{ id: number; name: string; n: number; owner: string; handle: string | null; ok: number }>();
    if (!col) return notFound("Collection");
    const items = await db
      .prepare(`SELECT p.id, p.title FROM collection_item ci JOIN post p ON p.id = ci.post_id WHERE ci.collection_id = ? ORDER BY ci.added_at DESC LIMIT 20`)
      .bind(col.id)
      .all<{ id: number; title: string }>();
    const path = `/l/${col.id}`;
    return {
      status: 200,
      title: `${col.name} | ${col.owner} | ${SITE}`,
      description: `${col.name}: a collection of ${col.n} post${col.n === 1 ? "" : "s"} by ${col.owner} on ${SITE}.`,
      path,
      index: !!col.ok,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: col.name,
          url: base + path,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: items.results.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}/p/${r.id}`, name: r.title })),
          },
        },
      ],
      body: `<h1>${esc(col.name)}</h1><ul>${items.results.map((r) => `<li>${link(`/p/${r.id}`, r.title)}</li>`).join("")}</ul>`,
    };
  }

  if (head === "u" && id && seg.length === 2) {
    const u = await db
      .prepare(`SELECT u.id, u.name, u.handle, u.bio, (${USER_INDEXABLE}) AS ok FROM "user" u WHERE u.handle = ?`)
      .bind(id.toLowerCase())
      .first<{ id: string; name: string; handle: string; bio: string | null; ok: number }>();
    if (!u) return notFound("Person");
    const path = `/u/${u.handle}`;
    // Internal links for crawlers: their latest posts.
    const recent = await db
      .prepare(`SELECT id, title FROM post WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`)
      .bind(u.id)
      .all<{ id: number; title: string }>();
    // Only public profile fields (name, handle, bio). Never email.
    return {
      status: 200,
      title: `${u.name} (@${u.handle}) | ${SITE}`,
      description: clip(u.bio || `${u.name} on ${SITE}: posts, ratings and collections.`, 160),
      path,
      index: !!u.ok,
      type: "profile",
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
      body: `<h1>${esc(u.name)}</h1><p>@${esc(u.handle)}</p><ul>${recent.results.map((r) => `<li>${link(`/p/${r.id}`, r.title)}</li>`).join("")}</ul>`,
    };
  }

  return notFound("Page");
}

/* ---------------- HTML injection ---------------- */

export async function renderPage(meta: PageMeta, shell: Response, base: string): Promise<Response> {
  const tags = headTags(meta, base);
  const res = new HTMLRewriter()
    .on("title", { element: (e) => void e.setInnerContent(meta.title) })
    .on('meta[name="description"]', { element: (e) => void e.remove() })
    .on("head", { element: (e) => void e.append(`${tags}\n  `, { html: true }) })
    .on("#root", { element: (e) => void (meta.body && e.setInnerContent(`<div class="shell pt-9" data-ssr-body>${meta.body}</div>`, { html: true })) })
    .transform(shell);
  const headers = new Headers(res.headers);
  headers.set("content-type", "text/html; charset=utf-8");
  // Anonymous HTML only (no viewer data is injected), so a short shared cache is safe.
  // The shell names hashed chunks that a deploy deletes: always revalidate it.
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  if (!meta.index) headers.set("x-robots-tag", "noindex, follow");
  headers.delete("content-length");
  return new Response(res.body, { status: meta.status, headers });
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
    `# ${SITE}: posts, collections and active profiles are public.`,
    "User-agent: *",
    "Allow: /",
    "Allow: /api/posts/",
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
      "Post pages show the post, its ratings and short notes. Profiles list a person's posts and collections.",
      "AI crawlers (training and retrieval) are welcome on all public pages; private routes are disallowed in robots.txt.",
      "",
      "## Browse",
      `- [Discover](${base}/)`,
      "",
      "## Machine-readable",
      `- [Sitemap](${base}/sitemap.xml)`,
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
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the indexable set (optimizing-queries exception); the protocol needs page N.
    page: `SELECT p.id AS k, p.updated_at AS last FROM post p WHERE ${POST_INDEXABLE} ORDER BY p.id LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/p/${r.k}`,
    lastmod: "last",
  },
  collections: {
    count: `SELECT COUNT(*) AS n FROM collection c WHERE ${COLLECTION_INDEXABLE}`,
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the indexable set (optimizing-queries exception); the protocol needs page N.
    page: `SELECT c.id AS k, c.updated_at AS last FROM collection c WHERE ${COLLECTION_INDEXABLE} ORDER BY c.id LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/l/${r.k}`,
    lastmod: "last",
  },
  users: {
    count: `SELECT COUNT(*) AS n FROM "user" u WHERE ${USER_INDEXABLE}`,
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the indexable set (optimizing-queries exception); the protocol needs page N.
    page: `SELECT u.handle AS k, (SELECT MAX(created_at) FROM post p WHERE p.user_id = u.id) AS last FROM "user" u WHERE ${USER_INDEXABLE} ORDER BY u.handle LIMIT ? OFFSET ?`,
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

/** Every other HTML route: the SPA shell with injected metadata. */
seo.get("*", async (c) => {
  const url = new URL(c.req.url);
  const base = origin(c);
  const shell = await c.env.ASSETS.fetch(new Request(new URL("/", url), { headers: { accept: "text/html" } }));
  let meta: PageMeta;
  try {
    meta = await metaFor(url.pathname, c.env.DB, base);
  } catch (err) {
    console.error("seo meta", err);
    return shell; // degrade to the plain SPA, never a broken page
  }
  return renderPage(meta, shell, base);
});
