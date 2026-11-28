# Stacks

Goodreads for Substack articles, and a full-stack boilerplate you can deploy in an afternoon and then turn into your own idea.

- Rate articles 1–5, add a one-line note, and shelve them as **Want**, **Read** or **Shelved**.
- **Discover**: top rated this week, new posts from publications you follow, browsing by category, publications to follow.
- **Search** by title, writer or publication (D1 full-text search).
- Public profile at `/u/:handle`; your shelves at `/me`.
- 1,038 real, active Substack publications, read only through their official RSS feeds. A cron job re-polls them every 6 hours. Readers can add any publication by pasting its URL.
- Stacks stores metadata only and links out to Substack for reading.

**Stack:** one Cloudflare Worker serves both the React 19 + Vite 8 + React Router SPA (static assets) and a Hono API on `/api/*`. It also uses D1 with FTS5, R2 for cached cover images, a Cron Trigger, Better Auth 1.7 (email + password, optional GitHub), Tailwind v4 and Vercel's UI SDK primitives. Tests run on Vitest inside the Workers runtime against a real local D1.

There is one deploy, and there is no CORS or second host to manage.

## Quickstart

Requires Node 22+ (24 recommended).

```bash
git clone https://github.com/dhruv575/boilerplate stacks && cd stacks
npm install
cp .dev.vars.example .dev.vars      # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
npx wrangler d1 migrations apply DB --local
npm run seed:demo                   # 10 demo publications, 60 articles, a few readers
npm run dev                         # http://localhost:5173
```

Sign in with `demo@stacks.local` / `stacks-demo`, or create an account with email and password (no setup needed). A GitHub button appears once you add `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` to `.dev.vars`.

Add more providers later (Google, Apple, …) in `src/server/auth.ts`. Password reset needs an email sender (Resend, SES, …); wire it into `emailAndPassword.sendResetPassword` when you have one.

To load the real catalog (1,000+ publications, which takes a few minutes; it fetches each `/feed` politely, 4 at a time):

```bash
npm run seed                # or: npm run seed -- --limit 50
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with the Worker, local D1 and R2 |
| `npm run build` | Production build |
| `npm run typecheck` | Type-check the app, worker and tests |
| `npm test` | Vitest in the Workers runtime (real D1) |
| `npm run db:migrate` | Apply migrations locally |
| `npm run seed:demo` | Reset app data to the fixture |
| `npm run seed` | Fetch every feed in `seed/publications.json` into local D1 |
| `npm run cf-typegen` | Regenerate binding types after editing `wrangler.jsonc` |

## Project layout

```
src/client/   React app: pages/, components/, ui/ (primitives), lib/, styles/tokens.css
src/server/   Hono app: app.ts, auth.ts, feeds.ts, cron.ts, db.ts, routes/
src/shared/   API types shared by both sides
migrations/   D1 SQL (Better Auth schema, app tables + FTS5)
seed/         publications.json, seed.mjs, validate.mjs, demo-data.mjs
test/         Workers Vitest tests
wrangler.jsonc  AGENTS.md  README.md
```

`AGENTS.md` explains the architecture, conventions, design rules and a step-by-step recipe for adding a feature. Point your coding agent at it.

## Deploy to Cloudflare

Live demo: **https://stacks.dhruv575.workers.dev** (Workers Free plan). It runs D1 `stacks-db`, R2 `stacks-covers` and a 6-hourly cron. Its database holds the full 1,038-publication catalog. The demo accounts are not created there because their password is public; sign up with email instead.

To deploy your own fork:

```bash
npx wrangler login
npx wrangler d1 create stacks-db           # put the printed database_id in wrangler.jsonc
npx wrangler r2 bucket create stacks-covers
npx wrangler d1 migrations apply DB --remote

npx wrangler secret put BETTER_AUTH_SECRET   # openssl rand -base64 32
npx wrangler secret put BETTER_AUTH_URL      # https://stacks.<you>.workers.dev (or your domain); also set PUBLIC_URL in wrangler.jsonc
npx wrangler secret put GITHUB_CLIENT_ID     # optional
npx wrangler secret put GITHUB_CLIENT_SECRET

npm run deploy
```

**GitHub sign-in (optional).** Create a GitHub OAuth app with callback `<BETTER_AUTH_URL>/api/auth/callback/github`; for local dev, a second app pointing at `http://localhost:5173`.

**Production data.** `npm run seed` writes to the local database only. To seed production, seed locally (`npm run seed`), export the content (`npx wrangler d1 export DB --local --no-schema --table publication --table article --output seed/.generated/content.sql`), then run `npx wrangler d1 execute DB --remote --file seed/.generated/content.sql`. That's how the live demo was loaded (15 MB, one import). After that, the cron keeps it fresh.

**Cover images.** `/api/img/:id?w=160|320|640|960|1456` returns display-sized WebP, and the client serves it through `srcset`/`sizes`. Substack-hosted covers (nearly all of them) are resized by Substack's public image CDN, which is free with no quota. Each size is stored once in R2.
Cloudflare Images (`cf.image`) was evaluated and is **off by default** (`IMAGE_TRANSFORMS="0"`):
- The Free plan allows 5,000 unique transformations a month. After that, new transformations fail with error 9422.
- Roughly 20k covers × 5 widths would exhaust that within days.
- The URL form (`/cdn-cgi/image/`) also needs a dashboard toggle (Images → Transformations) and an allowed-origins list for remote hosts.

If you set `IMAGE_TRANSFORMS="1"`, `cf.image` resizes only non-Substack covers and falls back to the original on error. `wrangler dev` applies a low-fidelity local mock. Check your plan's quota first.

**SEO.** Set `PUBLIC_URL` in `wrangler.jsonc` to your production origin. It drives canonical URLs, OG tags, robots.txt and the sitemap. The Worker serves `/robots.txt`, `/sitemap.xml`, `/sitemaps/*.xml` and `/llms.txt`, and injects per-route meta and JSON-LD into the HTML (see `.agents/skills/seo/SKILL.md`).

**Cron budget.** Each run polls 45 feeds, which fits the Free plan's subrequest limit. On the Paid plan, raise `REFRESH_LIMIT` in `src/server/cron.ts` so every publication is polled every 6 hours.

## Agent skills

Recommended [skills.sh](https://skills.sh) installs for agents working on this repo:

```bash
npx skills add cloudflare/skills
npx skills add better-auth/skills
npx skills add anthropics/skills --skill frontend-design
npx skills add anthropics/skills --skill webapp-testing
npx skills add vercel-labs/ui --skill ui-sdk
npx skills add vercel-labs/agent-skills --skill react-best-practices
```

Repo skills in `.agents/skills/` (read by Codex and Claude Code): `web-responsiveness`, `react-design`, `seo`. Audits against them are in `docs/audit/`.

## About the seed list

`seed/publications.json` holds 1,038 real, active Substack publications. Every one serves Substack RSS at `/feed`, has posted since 2025-06-01, and, for hand-curated entries, has a feed title or author that matches the intended name. Tools, all of which only ever request `/feed` URLs (never substack.com pages, leaderboards or internal APIs):

- `node seed/validate.mjs candidates.json`: check candidates (`[{ "url", "name", "category" }]`) with concurrency 4 and a 10s timeout, and merge the survivors.
- `node seed/discover.mjs --out found.json`: list `*.substack.com` publications that the feeds you already have link to, then validate them.
- `node seed/prune.mjs --candidates cand*.json`: after `npm run seed`, drop inactive or mis-identified entries.

## License

See [LICENSE](./LICENSE).
