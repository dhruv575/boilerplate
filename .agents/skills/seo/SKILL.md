---
name: seo
description: Search, social and AI-crawler rules for the app (React Router framework mode: server-rendered pages on Cloudflare Workers). Use when adding or changing a public route, page title or copy, slugs/URLs, robots/sitemap/llms.txt, structured data, OG images, or anything that decides whether a page is indexable; and when a page shows the wrong title/preview, is missing from search, or appears with private data.
---

# SEO

Crawlers get correct tags in the **first HTML response** without JS: each route's `loader` returns `metaFor()` (`src/server/seo.ts`) and its `meta` export renders it; the client `<Seo>` mirrors it on client-side navigation and renders nothing while server tags show.

## Rules

- **Head tags.** Every public route has a `metaFor()` entry and a route module with `loader`, `meta` and `headers` (copy `src/client/routes/post.tsx`): title, description, robots, canonical, OG/Twitter, JSON-LD, and the real server-rendered body (one `h1`, real text, internal links). Titles are unique (`<thing> | <context> | <App>`); descriptions 50–160 chars from real data with a non-empty fallback. Escape with `esc()` and `jsonLd()`.
  - Do: `{ title: \`${a.title} | ${a.pub_name} | App\`, description: clip(a.subtitle || fallback, 160) }`. Don't: `document.title` in an effect, or one generic title for every route.
- **Canonicals.** One absolute canonical per entity from the request origin; `og:url` matches; none on noindex pages. Slugs are stable (collisions get a suffix, renames keep a 301); categories canonicalize case-insensitively.
- **Indexability.** Missing → real 404 + noindex (the loader's status comes from `metaFor()`). Thin → `noindex, follow` via shared SQL fragments (`ARTICLE_INDEXABLE`, `PUB_INDEXABLE`, `USER_INDEXABLE`). Private pages (`/search`, `/me`, `/following`, `/account`) are noindex in meta, `X-Robots-Tag` and robots.txt. No mass-produced thin variants.
- **Sitemaps.** `/sitemap.xml` indexes paged files of ≤5,000 indexable URLs with real `lastmod`; never drop URLs silently; errors are 503 `Retry-After`, never an empty 200.
- **robots.txt and AI crawlers.** Allow public pages, disallow `/api/` (except `/api/img/`) and private routes, absolute `Sitemap:`. AI crawler policy lives in `BLOCKED_BOTS` (default allow). `/llms.txt` describes the site.
- **Structured data** matches the page (BlogPosting/Article, ProfilePage/Person, BreadcrumbList, WebSite/Organization); counts only when shown. Feeds: RSS 2.0 sitewide and per author, advertised with `<link rel="alternate" type="application/rss+xml">`.
- **Social cards.** 1200×630 JPEG default (`public/og.jpg`) with size and alt; article covers with `summary_large_image`; never SVG or favicon.
- **Privacy.** Server HTML is anonymous and publicly cacheable; no email or private data in any SEO surface.
- **Internal links.** Real `<a href>` in server bodies; no crawl traps.

## Checklist

- [ ] S1 Every public route has server-injected title, description, robots and canonical in the initial HTML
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
- [ ] S15 JSON-LD types match pages (BlogPosting/Article, ProfilePage/Person, BreadcrumbList, WebSite/Organization); counts only when shown
- [ ] S16 OG image: 1200×630 JPEG default; article cover otherwise; alt text; `summary_large_image`
- [ ] S17 Server HTML is anonymous and publicly cacheable; no private data in any SEO surface
- [ ] S18 Internal links in server bodies; no crawl traps
- [ ] S19 Tests cover robots, sitemaps, page meta (`test/seo.test.ts`, `e2e/skills/seo.spec.ts`), 404s and escaping
- [ ] S20 Lighthouse SEO is 1.0 on home, article, publication, category and profile

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `src/server/seo.ts`, `src/client/components/Seo.tsx`, `src/server/pages.ts`, `src/shared/page.ts`, `src/client/lib/page.ts`, `src/client/routes/`, `test/seo.test.ts`.
