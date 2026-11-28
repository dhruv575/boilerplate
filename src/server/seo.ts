/*
 * SEO for an SPA on Workers. Crawlers get real tags without running client JS:
 *
 * - HTML routes (/, /a/:id, /p/:slug, /u/:handle, /c/:name, private pages) are served by
 *   the Worker first (wrangler.jsonc run_worker_first). We fetch index.html from ASSETS
 *   and HTMLRewriter injects title, description, canonical, robots, OG/Twitter, JSON-LD,
 *   and a small server-rendered body (h1, text, links) into #root that React replaces.
 * - /robots.txt, /sitemap.xml (index), /sitemaps/*.xml, /llms.txt.
 *
 * Rules live in .agents/skills/seo/SKILL.md. Every injected value is escaped here.
 */
import { Hono } from "hono";

import { CATEGORIES } from "../shared/types";
import { opt } from "./bootstrap";
import type { AppEnv } from "./env";
import { og } from "./og";

export const seo = new Hono<AppEnv>();
seo.route("/", og);

/* ---------------- helpers ---------------- */

const SITE = "Stxcks";
const DEFAULT_DESCRIPTION = "Ratings and notes from readers on the best Substack articles. See what's worth reading, then rate it yourself.";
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
 * Principle: index pages where Stxcks adds original value. Cosign's rule applies:
 * noindex when absent or too thin, and never put a noindexed URL in the sitemap.
 */
/** Articles: at least 1 reader rating or note (notes live on the rating row). Otherwise the page is a copy of a feed excerpt. */
export const ARTICLE_INDEXABLE = `a.rating_count > 0`; // every rating has stars; notes live on ratings (partial index article_rated_idx)
/** Publications: every publication with at least one post (its post list and ratings are ours). */
export const PUB_INDEXABLE = `p.article_count > 0`;
/** Reader profiles need at least 3 public ratings. */
export const USER_INDEXABLE = `u.handle IS NOT NULL AND (SELECT COUNT(*) FROM rating r WHERE r.user_id = u.id) >= 3`;

/* ---------------- per-route metadata ---------------- */

const notFound = (what: string): PageMeta => ({
  status: 404,
  title: `${what} not found | ${SITE}`,
  description: DEFAULT_DESCRIPTION,
  path: null,
  index: false,
});

const privatePage = (title: string): PageMeta => ({ status: 200, title: `${title} | ${SITE}`, description: DEFAULT_DESCRIPTION, path: null, index: false });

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
    return {
      status: 200,
      title: `${SITE} | What's worth reading on Substack`,
      description: DEFAULT_DESCRIPTION,
      path: "/",
      index: true,
      jsonLd: [
        { "@context": "https://schema.org", "@type": "WebSite", name: SITE, url: `${base}/` },
        { "@context": "https://schema.org", "@type": "Organization", name: SITE, url: `${base}/`, logo: `${base}/favicon.svg` },
      ],
      body: `<h1>${SITE}</h1><p>${esc(DEFAULT_DESCRIPTION)}</p><nav>${CATEGORIES.map((c) => link(`/c/${encodeURIComponent(c)}`, c)).join(" ")}</nav>`,
    };
  }

  const [head, id] = seg;
  if (seg.length === 1 && ["search", "me", "following", "account", "welcome", "friends"].includes(head)) {
    return privatePage(
      { search: "Search", me: "Your shelves", following: "Following", account: "Your account", welcome: "Welcome", friends: "Friends" }[head]!,
    );
  }
  if (seg.length === 3 && head === "u" && seg[2] === "friends") return privatePage("Friends");
  if (seg.length === 3 && head === "u" && seg[2] === "ratings") return privatePage("Ratings");
  if (seg.length === 2 && head === "account" && id === "settings") return privatePage("Settings");
  if (seg.length === 2 && head === "account" && id === "edit") return privatePage("Edit profile");

  if (head === "a" && id && seg.length === 2) {
    if (!/^\d+$/.test(id)) return notFound("Article");
    const a = await db
      .prepare(
        `SELECT a.id, a.title, a.subtitle, a.excerpt, a.author, a.url, a.published_at, a.cover_url,
                p.slug, p.name AS pub_name, p.url AS pub_url, p.category,
                a.rating_count AS n,
                CASE WHEN a.rating_count > 0 THEN a.rating_sum * 1.0 / a.rating_count END AS avg
         FROM article a JOIN publication p ON p.id = a.publication_id WHERE a.id = ?`,
      )
      .bind(Number(id))
      .first<{
        id: number;
        title: string;
        subtitle: string | null;
        excerpt: string | null;
        author: string | null;
        url: string;
        published_at: number;
        cover_url: string | null;
        slug: string;
        pub_name: string;
        pub_url: string;
        category: string;
        n: number;
        avg: number | null;
      }>();
    if (!a) return notFound("Article");
    const rated = a.n > 0 ? ` Rated ${a.avg!.toFixed(1)}/5 by ${a.n} reader${a.n === 1 ? "" : "s"} on ${SITE}.` : "";
    const description = clip(`${a.subtitle || a.excerpt || `${a.title}, from ${a.pub_name}.`}${rated}`, 160);
    const path = `/a/${a.id}`;
    const cover = a.cover_url ? `/api/img/${a.id}?w=1456` : null;
    return {
      status: 200,
      title: `${a.title} | ${a.pub_name} | ${SITE}`,
      description,
      path,
      index: a.n >= 1,
      type: "article",
      image: `/og/a/${a.id}.png`,
      imageAlt: `${a.title}, from ${a.pub_name}${a.n > 0 ? `, rated ${a.avg!.toFixed(1)}/5` : ""}`,
      publishedAt: a.published_at,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: clip(a.title, 110),
          description,
          url: base + path,
          mainEntityOfPage: base + path,
          datePublished: iso(a.published_at),
          ...(cover ? { image: [base + cover] } : {}),
          ...(a.author ? { author: { "@type": "Person", name: a.author } } : {}),
          publisher: { "@type": "Organization", name: a.pub_name, url: a.pub_url },
          isBasedOn: a.url,
          ...(a.n > 0
            ? { aggregateRating: { "@type": "AggregateRating", ratingValue: Number(a.avg!.toFixed(2)), ratingCount: a.n, bestRating: 5, worstRating: 1 } }
            : {}),
        },
        crumbs(base, [
          [SITE, "/"],
          [a.category, `/c/${encodeURIComponent(a.category)}`],
          [a.pub_name, `/p/${a.slug}`],
          [a.title, path],
        ]),
      ],
      body: `<article><p>${link(`/p/${a.slug}`, a.pub_name)}${a.author ? ` | ${esc(a.author)}` : ""}</p><h1>${esc(a.title)}</h1>${a.excerpt ? `<p>${esc(a.excerpt)}</p>` : ""}<p>${link(a.url, "Read on Substack")}</p></article>`,
    };
  }

  if (head === "p" && id && seg.length === 2) {
    const p = await db
      .prepare(
        `SELECT p.id, p.slug, p.name, p.author, p.description, p.url, p.category, p.image,
                p.article_count AS n
         FROM publication p WHERE p.slug = ?`,
      )
      .bind(id)
      .first<{
        id: number;
        slug: string;
        name: string;
        author: string | null;
        description: string | null;
        url: string;
        category: string;
        image: string | null;
        n: number;
      }>();
    if (!p) return notFound("Publication");
    const recent = await db
      .prepare(`SELECT id, title FROM article WHERE publication_id = ? ORDER BY published_at DESC LIMIT 10`)
      .bind(p.id)
      .all<{ id: number; title: string }>();
    const path = `/p/${p.slug}`;
    const description = clip(p.description || `${p.name}${p.author ? ` by ${p.author}` : ""}: recent posts and reader ratings on ${SITE}.`, 160);
    return {
      status: 200,
      title: `${p.name} | ${SITE}`,
      description,
      path,
      index: p.n >= 1,
      image: `/og/p/${p.slug}.png`,
      imageAlt: `${p.name} on ${SITE}`,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: p.name,
          url: base + path,
          description,
          about: {
            "@type": "Organization",
            name: p.name,
            url: p.url,
            sameAs: [p.url],
            ...(p.image?.startsWith("https://") ? { logo: p.image } : {}),
            ...(p.author ? { founder: { "@type": "Person", name: p.author } } : {}),
          },
          mainEntity: {
            "@type": "ItemList",
            itemListElement: recent.results.map((r, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}/a/${r.id}`, name: r.title })),
          },
        },
        crumbs(base, [
          [SITE, "/"],
          [p.category, `/c/${encodeURIComponent(p.category)}`],
          [p.name, path],
        ]),
      ],
      body: `<h1>${esc(p.name)}</h1>${p.description ? `<p>${esc(p.description)}</p>` : ""}<ul>${recent.results.map((r) => `<li>${link(`/a/${r.id}`, r.title)}</li>`).join("")}</ul>`,
    };
  }

  if (head === "c" && id && seg.length === 2) {
    const name = CATEGORIES.find((c) => c.toLowerCase() === id.toLowerCase());
    if (!name) return notFound("Category");
    const top = await db
      .prepare(
        `SELECT p.slug, p.name FROM publication p WHERE p.category = ? AND ${PUB_INDEXABLE}
         ORDER BY p.rating_count DESC, p.name LIMIT 30`,
      )
      .bind(name)
      .all<{ slug: string; name: string }>();
    const path = `/c/${encodeURIComponent(name)}`;
    return {
      status: 200,
      title: `${name} on Substack: top-rated articles | ${SITE}`,
      description: `The best ${name.toLowerCase()} writing on Substack, ranked by reader ratings on ${SITE}.`,
      path,
      index: top.results.length > 0,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name,
          url: base + path,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: top.results.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${base}/p/${p.slug}`, name: p.name })),
          },
        },
        crumbs(base, [
          [SITE, "/"],
          [name, path],
        ]),
      ],
      body: `<h1>${esc(name)}</h1><ul>${top.results.map((p) => `<li>${link(`/p/${p.slug}`, p.name)}</li>`).join("")}</ul>`,
    };
  }

  if (head === "u" && id && seg.length === 2) {
    const u = await db
      .prepare(
        `SELECT u.id, u.name, u.handle, (SELECT COUNT(*) FROM rating r WHERE r.user_id = u.id) AS n,
                (${USER_INDEXABLE}) AS ok
         FROM "user" u WHERE u.handle = ?`,
      )
      .bind(id)
      .first<{ id: string; name: string; handle: string; n: number; ok: number }>();
    if (!u) return notFound("Reader");
    const path = `/u/${u.handle}`;
    // Internal links for crawlers (seo S18): the reader's latest public ratings.
    const recent = await db
      .prepare(`SELECT a.id, a.title FROM rating r JOIN article a ON a.id = r.article_id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 10`)
      .bind(u.id)
      .all<{ id: number; title: string }>();
    // Only public profile fields (name, handle, rating count). Never email or shelves marked private.
    return {
      status: 200,
      title: `${u.name} (@${u.handle}) | ${SITE}`,
      description: `${u.name} has rated ${u.n} Substack article${u.n === 1 ? "" : "s"} on ${SITE}.`,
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
      body: `<h1>${esc(u.name)}</h1><p>@${esc(u.handle)} | ${u.n} ratings</p><ul>${recent.results.map((r) => `<li>${link(`/a/${r.id}`, r.title)}</li>`).join("")}</ul>`,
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
 * AI crawler policy is a per-project choice. Stxcks allows all crawlers, AI training
 * and retrieval included (user decision, 2026-11-27). To opt out, list user agents here;
 * each gets `Disallow: /`.
 */
export const BLOCKED_BOTS: string[] = [];

export function robotsTxt(base: string) {
  return [
    "# Stxcks: articles, publications, categories and active reader profiles are public.",
    "User-agent: *",
    "Allow: /",
    "Allow: /api/img/",
    "Disallow: /api/",
    "Disallow: /search",
    "Disallow: /me",
    "Disallow: /following",
    "Disallow: /account",
    "Disallow: /welcome",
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
      "Article pages show reader ratings and short notes, and link to the original post on Substack. Excerpts are at most 300 characters.",
      "AI crawlers (training and retrieval) are welcome on all public pages; private routes are disallowed in robots.txt.",
      "",
      "## Browse",
      `- [Discover](${base}/)`,
      ...CATEGORIES.map((cat) => `- [${cat}](${base}/c/${encodeURIComponent(cat)})`),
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
  publications: {
    count: `SELECT COUNT(*) AS n FROM publication p WHERE ${PUB_INDEXABLE}`,
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the small partial-indexed indexable set (optimizing-queries Q11 exception); the protocol needs page N.
    page: `SELECT p.slug AS k, p.last_published_at AS last FROM publication p WHERE ${PUB_INDEXABLE} ORDER BY p.id LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/p/${r.k}`,
    lastmod: "last",
  },
  articles: {
    count: `SELECT COUNT(*) AS n FROM article a WHERE ${ARTICLE_INDEXABLE}`,
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the small partial-indexed indexable set (optimizing-queries Q11 exception); the protocol needs page N.
    page: `SELECT a.id AS k, a.published_at AS last FROM article a WHERE ${ARTICLE_INDEXABLE} ORDER BY a.id LIMIT ? OFFSET ?`,
    loc: (r, base) => `${base}/a/${r.k}`,
    lastmod: "last",
  },
  users: {
    count: `SELECT COUNT(*) AS n FROM "user" u WHERE ${USER_INDEXABLE}`,
    // oxlint-disable-next-line stxcks/no-offset-pagination -- sitemap pages walk the small partial-indexed indexable set (optimizing-queries Q11 exception); the protocol needs page N.
    page: `SELECT u.handle AS k, (SELECT MAX(updated_at) FROM rating r WHERE r.user_id = u.id) AS last FROM "user" u WHERE ${USER_INDEXABLE} ORDER BY u.handle LIMIT ? OFFSET ?`,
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
      // Same rule as the category page's robots tag: only categories with an indexable publication.
      const r = await db.prepare(`SELECT DISTINCT p.category FROM publication p WHERE ${PUB_INDEXABLE}`).all<{ category: string }>();
      const live = new Set(r.results.map((x) => x.category));
      return urlset([{ loc: `${base}/` }, ...CATEGORIES.filter((cat) => live.has(cat)).map((cat) => ({ loc: `${base}/c/${encodeURIComponent(cat)}` }))]);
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
