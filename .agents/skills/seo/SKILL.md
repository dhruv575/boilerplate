---
name: seo
description: Search, social and AI-crawler rules for this app (React Router framework mode: server-rendered pages on Cloudflare Workers). Use when adding or changing a public route, page title or copy, slugs/URLs, robots/sitemap/llms.txt, structured data, OG images, or anything that decides whether a page is indexable; and when a page shows the wrong title/preview, is missing from search, or appears with private data.
---

# SEO

Crawlers and link unfurlers must get correct tags in the **first HTML response**, without
running JS. Every page is server-rendered: its route loader returns `metaFor()` (src/server/seo.ts)
and its `meta` export renders it. The client `<Seo>` component keeps tags right on client-side
navigation. Both follow the same rules.

## Rules

### Head tags (server first)

- **Every public route has an entry in `metaFor()` and a route module with `loader`, `meta` and `headers`** (copy `src/client/routes/post.tsx`). The first HTML carries title, description, robots, canonical, OG/Twitter and JSON-LD, and the real page body (one `h1`, real text, internal links) rendered with the loader's data. Search Console once flagged Cosign for "no declared canonical" when tags arrived late.
- **Unique title and description per page.** Titles take the form `<thing> · <context> · Stxcks`. Descriptions run 50–160 chars, are built from real data, and have a fallback that's never empty.
- **One `h1` per page**, matching the title's subject.
- **Mirror on the client.** Pages render `<Seo title description path index>` with the same title format and the same index rule. `<Seo>` renders nothing while the server's `meta` tags are showing, so each tag has one owner.
- **Escape everything.** Use `esc()` for attributes and text and `jsonLd()` for scripts (escapes `<`). Never interpolate raw DB strings into HTML.
- Do: `{ title: \`${a.title} · ${a.pub_name} · Stxcks\`, description: clip(a.subtitle || a.excerpt || fallback, 160) }`
- Don't: rely on `document.title` set in an effect, or ship a generic "Stxcks" title for every route.

### Canonical URLs and slugs

- **One canonical per entity:** `/a/:id`, `/p/:slug`, `/u/:handle`, `/c/:Category`. Make it absolute from the request origin (`origin()` in seo.ts; optional `PUBLIC_URL` override). `og:url` matches it.
- **Slugs are stable.** A publication slug comes from its host and never changes once issued. Collisions get a numeric suffix (seed.ts). If a slug must change, keep a 301 from the old one.
- **Category names are matched case-insensitively** and canonicalized to the `CATEGORIES` spelling.
- **No canonical on noindex pages** (search, shelves, account, 404s).
- We link out to the Substack original (`isBasedOn`, "Read on Substack") but do **not** canonicalize to it. Our page is ratings and notes, not a copy.

### Indexability and thin pages

- **Missing → real 404** (status 404, noindex). Never answer 200 for a missing entity: the loader's status comes from `metaFor()`.
- **Principle: index pages where Stxcks adds original value.** Cosign's rule: noindex when absent or too thin, and never put a noindexed URL in the sitemap.
- **Thin → `noindex, follow`.** The current per-type rules are user decisions. They live as SQL fragments (`ARTICLE_INDEXABLE`, `PUB_INDEXABLE`, `USER_INDEXABLE`) shared by pages and sitemaps:
  - Articles: at least 1 reader rating or note
  - Publications: every publication with at least 1 post
  - Profiles: a handle and at least 3 ratings
  - Categories: at least one indexable publication
- **A noindexed URL never appears in a sitemap**, and an indexable one always does.
- **Private and personal pages are noindex:** `/search`, `/me`, `/following`, `/account`. Send the `X-Robots-Tag` header and disallow them in robots.txt.
- Don't mass-produce thin variants (filters, sort orders, per-star pages). Add a new page type only with a thinness rule.

### Sitemaps

- `/sitemap.xml` is an **index** of `static`, `publications-N`, `articles-N` and `users-N`, with at most 5,000 URLs per file (the protocol allows 50,000 / 50 MB).
- **Never silently drop URLs:** the index lists every page. A file past the end is 404.
- **Never publish an empty 200 on error.** Return 503 with `Retry-After` and `no-store`.
- `lastmod` is the content's publication or last-rating time, not "now".
- Cache files for 1 hour. The inputs are public; no auth is involved.

### robots.txt and AI crawlers

- Allow everything public. Disallow `/api/` except `/api/img/` (OG images), plus the private routes. Give an absolute `Sitemap:`.
- **AI crawler access is a per-project choice, stated in `BLOCKED_BOTS` (src/server/seo.ts). The default is allow.** Stxcks allows everything: search, retrieval and training bots (GPTBot, ClaudeBot, Google-Extended, CCBot, …) get the same rules as `*`. To opt out, add user agents to `BLOCKED_BOTS` (each gets `Disallow: /`), record why, and update llms.txt and tests.
- `/llms.txt` is plain text: what the site is, the main sections, links to the sitemap and robots. It supplements crawlability and doesn't replace it.

### Structured data

- **Use the type that matches the page:**
  - Article → `Article` with `headline`, `datePublished`, `author` Person, `publisher` Organization, `image`, `isBasedOn`, and `aggregateRating` only when there are ratings
  - Publication and category → `CollectionPage` with an `ItemList`; the publication is an `Organization` with `sameAs`
  - Reader → `ProfilePage` + `Person` (creator-controlled, public fields only)
  - Hierarchical pages → `BreadcrumbList`
  - Home → `WebSite` + `Organization`
- **Only describe what's visible on the page.** No FAQ, review or rating markup that the page doesn't show.

### Social cards

- 1200×630 JPEG (`public/og.jpg`, ~40 KB) as the default, with `og:image:width/height` and alt text. Article pages use their cover via the proxy at `?w=1456` with `summary_large_image`.
- Never use an SVG or favicon as a preview image. Preview metadata reads only anonymous data.
- Per-article generated cards: not built. If added, cache them by every visible input plus a renderer version, and keep them public-only.

### Privacy

- Server HTML is **anonymous**: no viewer data, so `cache-control: public, max-age=300` is safe. Personal state loads client-side through the API.
- Never put email, private shelves or anything gated into meta tags, JSON-LD, sitemaps or llms.txt.

### Internal linking and crawl budget

- Server bodies link article → publication → category and publication → its 10 latest articles, and categories link to their top 30 publications. Use real `<a href>`.
- The home page links every category. Avoid crawl traps: no infinite query-string URLs in links, and search is disallowed.

## Checklist

- [ ] S1 Every public route has server-rendered title, description, robots and canonical in the initial HTML
- [ ] S2 Titles and descriptions are unique, data-driven, length-bounded, and never empty
- [ ] S3 One `h1` and real text in the server body; React replaces it without duplicate head tags
- [ ] S4 The client `<Seo>` mirrors title format and index rules on SPA navigation
- [ ] S5 All injected values are escaped (HTML and JSON-LD)
- [ ] S6 Absolute canonical from the request origin; `og:url` equals canonical; none on noindex pages
- [ ] S7 Stable slugs; case-insensitive category canonicalization
- [ ] S8 Missing entities return HTTP 404 + noindex; unknown paths are 404
- [ ] S9 Thin pages are `noindex, follow` with shared SQL rules
- [ ] S10 Private and search pages are noindex (meta + header + robots.txt)
- [ ] S11 Sitemap index + paged files ≤ 5,000 URLs, containing only indexable URLs, with real `lastmod`
- [ ] S12 Sitemap errors return 503 Retry-After, never an empty 200
- [ ] S13 robots.txt allows public pages, blocks /api (except images) and private routes, applies the stated AI-crawler policy (default allow), and has an absolute Sitemap
- [ ] S14 llms.txt present
- [ ] S15 JSON-LD types match pages (Article, CollectionPage/ItemList, ProfilePage/Person, BreadcrumbList, WebSite/Organization); ratings only when shown
- [ ] S16 OG image: 1200×630 JPEG default; article cover otherwise; alt text; `summary_large_image`
- [ ] S17 Server HTML is anonymous and publicly cacheable; no private data in any SEO surface
- [ ] S18 Internal links in server bodies; no crawl traps
- [ ] S19 Tests cover robots, sitemaps, page meta (test/seo.test.ts, e2e/skills/seo.spec.ts), 404s and escaping
- [ ] S20 Lighthouse SEO is 1.0 on home, article, publication, category and profile

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"seo"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- C:\dev\a16z\cosign\docs\ai-seo.md: publish contract, thin pages, sitemap serializer limits, structured-data types, measurement loop
- C:\dev\a16z\cosign\docs\seo-sitemaps.md: 5,000-URL files, never drop silently, 503 on failure, cache lifetimes
- C:\dev\a16z\cosign\docs\search-profile-indexing.md: metadata in the initial head (no-canonical incident), crawler admission, training vs retrieval bots, anonymous-only exports
- C:\dev\a16z\cosign\docs\OG_PREVIEWS.md: 1200×630, JPEG over PNG (1.15 MB → 103 KB), cache by visible inputs, anonymous readers, no SVG previews
- C:\dev\a16z\cosign\apps\cosign-main\app\robots.ts, app\sitemap.xml\route.ts, app\llms.txt\route.ts, app\layout.tsx (metadataBase), app\lists\[handle]\[slug]\page.tsx (thinness rule, ItemList), app\dash\dashboardSeo.ts (robots directives)
- C:\dev\hobbies\development_blogs\vercel\catalog.json: Next.js Learn SEO course (crawling and indexing, status codes, robots.txt, metadata, URL structure, rendering and ranking)
- src/server/seo.ts, src/server/pages.ts, src/shared/page.ts, src/client/lib/page.ts, src/client/routes/, src/client/components/Seo.tsx, test/seo.test.ts, e2e/skills/seo.spec.ts
