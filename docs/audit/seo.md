# SEO audit

Date: 2026-11-27. Audited against `.agents/skills/seo/SKILL.md` (S1–S20).
Status: **pass**, **fixed** (changed in this pass), **n/a**.

Before this pass, every URL returned the same SPA shell: title "Stacks", one generic description, no canonical, no OG or JSON-LD, no robots.txt or sitemap, and 200 for every path. Nearly every item below is **fixed**.

| # | Item | Status | Where |
|---|---|---|---|
| S1 | Server-injected head tags in the first HTML | **fixed** | `src/server/seo.ts` `metaFor` + `renderPage` (HTMLRewriter); `src/server/index.ts` routes non-API requests there; `wrangler.jsonc` `run_worker_first: ["/*", "!/assets/*", …]` |
| S2 | Unique, bounded, never-empty titles and descriptions | **fixed** | `metaFor` (`clip(…, 160)`, data-driven fallbacks); client fallback in `components/Seo.tsx` |
| S3 | One h1 and real text server-side; no duplicate head tags | **fixed** | `#root` server body; `main.tsx` removes `[data-ssr]`; `index.html` title/description marked `data-ssr`. Verified in the browser: 1 title, 1 description, server body replaced. |
| S4 | Client mirrors format and index rules | **fixed** | `<Seo>` in Discover, Article, Publication, Category, Profile, Search, Shelves, Following, Account, NotFound |
| S5 | Escaping | **fixed** | `esc()`, `jsonLd()`; tested with hostile strings |
| S6 | Absolute canonical; og:url = canonical; none on noindex | **fixed** | `PUBLIC_URL` var; `headTags()` |
| S7 | Stable slugs; category canonicalization | pass / **fixed** | Slugs from the host (`feeds.ts slugFromUrl`, collision suffix in `seed/seed.mjs`); `/c/culture` resolves to the `Culture` canonical |
| S8 | Real 404s | **fixed** | `notFound()` meta → status 404 + noindex; unknown paths are 404 (previously a 200 SPA shell) |
| S9 | Thin pages noindex,follow via shared SQL | **fixed** | Principle: index where Stacks adds original value. Rules (user decision, option A): `ARTICLE_INDEXABLE` = ≥1 rating or note; `PUB_INDEXABLE` = ≥1 post (all publications); `USER_INDEXABLE` = handle + ≥3 ratings; categories need an indexable publication |
| S10 | Private and search pages noindex | **fixed** | meta + `X-Robots-Tag` + robots.txt Disallow for `/search`, `/me`, `/following`, `/account` (incl. `/account/edit`), `/welcome` |
| S11 | Sitemap index + paged files | **fixed** | `/sitemap.xml` → `static`, `publications-N`, `articles-N`, `users-N`, with `SITEMAP_PAGE` = 5,000. Local data (2026-11-27): 1,038 of 1,038 publications and 26 of 19,891 articles are indexable. |
| S12 | 503 on failure | **fixed** | `unavailable()` |
| S13 | robots.txt | **fixed** | `robotsTxt()`. AI crawlers (training and retrieval) are allowed by user decision on 2026-11-27; `BLOCKED_BOTS` is empty. Private-path disallows are kept. |
| S14 | llms.txt | **fixed** | `/llms.txt` (states that AI crawlers are welcome) |
| S15 | JSON-LD types | **fixed** | Article (+AggregateRating only when rated) + BreadcrumbList; CollectionPage/ItemList + Organization; ProfilePage/Person; WebSite + Organization |
| S16 | OG image | **fixed** | `public/og.jpg` 1200×630, 37 KB JPEG; article cover via `/api/img/:id?w=1456`; alt text; `summary_large_image`. Generated per-article cards were not built (cost vs benefit). |
| S17 | Anonymous, cacheable HTML; no private data | **fixed** | `renderPage` injects only public fields, `cache-control: public, max-age=0, must-revalidate` (the shell names hashed chunks a deploy deletes; the client also reloads once on a stale-chunk error); profiles expose name, handle and rating count only |
| S18 | Internal links; no crawl traps | **fixed** | Server bodies link home → categories → publications → articles; search disallowed |
| S19 | Tests | **fixed** | `test/seo.test.ts` (13 tests: robots, llms, sitemap index/pages/404, meta per route, thin noindex, 404s, private noindex, injection, escaping) |
| S20 | Lighthouse SEO 1.0 | **fixed** | Mobile, `vite preview`: `/`, `/a/13493`, `/p/astralcodexten`, `/c/Technology`, `/u/demo` all score **1.00**. The first run caught a missing client meta description on `/` and `/a/:id`, now fixed. |

## Not done / limits

- **No full SSR.** Server bodies are a minimal semantic summary that React replaces. Google renders JS anyway; this pass is for non-JS crawlers and unfurlers.
- **Slug renames have no redirect table yet.** Slugs are never renamed today; add 301s if that changes.
- **Search Console and IndexNow aren't wired up.** That needs a deployed domain, which is out of scope (no deploy).
- `PUBLIC_URL` defaults to `http://localhost:5173` and must be set to the production origin before deploying.

Round 5 (2026-11-27): the new routes `/account`, `/account/edit` and `/welcome` are private (`privatePage` in `seo.ts`, robots Disallow, tested). Public profiles now carry the bio as their description and stay under `USER_INDEXABLE`.
