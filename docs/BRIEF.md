# Boilerplate brief: "Stxcks" (working name)

Goodreads for Substack articles. A small, real app that a reader deploys in an afternoon and then reshapes into their own idea.

## What it does

- **Sign in** with Google or GitHub (Better Auth). Email/password is optional.
- **Library:** browse a seeded catalog of Substack articles (title, publication, author, date, excerpt, cover, link out).
- **Search** by title, author or publication. Uses D1 full-text search (FTS5).
- **Rate** an article 1–5 and mark it as Want to read, Read, or Shelved, with an optional one-line note.
- **Discover:** Top rated this week, New from publications you follow, and By category.
- **Profile:** your shelves and ratings, plus a public `/u/:handle` page.
- **Freshness:** a cron Worker re-polls each publication's `/feed` every 6 hours and inserts new posts.

We store metadata only and always link to Substack to read. That respects Substack's terms and sends traffic to the writers.

## Screens

1. `/` Discover: search bar, a "Top this week" rail, and a "New from your follows" list.
2. `/search?q=`: result rows.
3. `/a/:id` Article: cover, title, publication, excerpt, the rating stars, shelf buttons, the average rating, and recent notes.
4. `/p/:slug` Publication: header, a follow button, and its latest posts.
5. `/me` Shelves: Want / Read tabs.
6. `/u/:handle`: public shelf.
7. Sign-in sheet.

## Stack (one Cloudflare Worker, one deploy)

| Piece       | Choice                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------------------------------------- |
| Frontend    | React 19 + Vite 8 + React Router, served as Workers static assets                                                 |
| API         | Hono on the same Worker (`/api/*`)                                                                                |
| Database    | D1 + FTS5, migrations via `wrangler d1 migrations`                                                                |
| Storage     | R2: cached cover images, so we don't hotlink                                                                      |
| Jobs        | Cron Trigger: RSS refresh                                                                                         |
| Auth        | Better Auth 1.7 with D1 passed directly (no adapter)                                                              |
| UI          | Tailwind v4 + **UI SDK** (`@ui-sdk/react`) primitives styled with our tokens. UI SDK is beta; we pin the version. |
| Tests       | Vitest + `@cloudflare/vitest-pool-workers` (real D1 in tests)                                                     |
| Agent setup | `AGENTS.md` for Codex, plus a `skills` list installed via skills.sh                                               |

No Railway, no CORS, no second host.

## Look: Cosign rules with agentComms personality

- **Light theme (default):** Cosign tokens. White background, `#171717` ink, `#737373` muted, `#e5e5e5` hairlines, a single blue accent `#2563eb` used only for primary actions and links.
- **Dark theme:** agentComms warm charcoal. `#101012` background, `#242428` surface, `#F2F2EF` ink, with amber `#E3BC80` used only for "new".
- Geist throughout, tight negative tracking on large text, and tabular numbers for ratings.
- **No** shadows (except dialogs), gradients, glass, uppercase eyebrows or tagline subtitles. Sentence-case labels. Buttons are named by their result ("Rate", "Add to Want").
- Rows instead of heavy cards: cover thumbnail, title, publication · date · ★ 4.2, then a hairline divider.
- Rounded pills for filters and tabs (agentComms), with an animated active indicator.
- Motion: one easing `cubic-bezier(0.2,0,0,1)`, 150–250ms, press scale 0.96, honoring reduced motion.
- **Signature detail:** articles without a cover get a generated cover. It's a simple shape and color pattern derived from the publication name, so it's consistent per publication (like agentComms's generated avatars).
- Mobile: bottom tab bar (Discover / Search / Shelves / Me), 44px touch targets.

## Data model

`user, session, account, verification` (Better Auth) ·
`publication(id, slug, name, author, url, category, image, last_polled_at)` ·
`article(id, publication_id, title, subtitle, url, published_at, excerpt, cover_key)` + `article_fts` ·
`rating(user_id, article_id, stars, note, created_at)` ·
`shelf(user_id, article_id, status)` ·
`follow(user_id, publication_id)`

## Repo shape

```
src/client/   React app (pages, components, ui/ primitives, styles/tokens.css)
src/server/   Hono app (routes/, auth.ts, feeds.ts, cron.ts)
migrations/   D1 SQL
seed/         publications.json (+ seed script)
test/
wrangler.jsonc  AGENTS.md  README.md
```

## Open decision: the seed list

Substack's terms forbid scraping the site, so I won't crawl the leaderboards. Using the official RSS feed of a publication you know is the defensible route. Options:

- **A (recommended):** a hand-curated `seed/publications.json` with about 300 well-known publications (subdomain plus category), which we write once. Each one is fetched only through `/feed`. Readers add more publications from the app by pasting a URL.
- **B:** 10k publications from the internal category API. Bigger and more impressive, but it's a terms-of-service risk, and it would be in a public template that beginners copy.
