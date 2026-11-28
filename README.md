# Stacks

Goodreads for Substack articles, and a full-stack boilerplate you can deploy in an afternoon and then turn into your own idea.

- Rate articles 1–5, add a one-line note, and shelve them as **Want**, **Read** or **Shelved**.
- **Discover**: top rated this week, new posts from publications you follow, browsing by category, publications to follow.
- **Search** by title, writer or publication (D1 full-text search).
- Public profile at `/u/:handle`; your shelves at `/me`.
- 1,038 real, active Substack publications, read only through their official RSS feeds. A cron job re-polls them every 6 hours. Readers can add any publication by pasting its URL.
- Stacks stores metadata only and links out to Substack for reading.

**Stack:** one Cloudflare Worker serves both the React 19 + Vite 8 + React Router SPA (static assets) and a Hono API on `/api/*`. It also uses D1 with FTS5, R2 for cached images and share cards, a Cron Trigger, Better Auth 1.7 (email + password, optional GitHub), Tailwind v4 and Vercel's UI SDK primitives.

**Bun runs your tooling; Cloudflare runs your app.** Installs, scripts, seeding, unit tests (`bun test`), lint (Biome) and E2E (Playwright) all go through Bun. In production the Worker runs on Cloudflare's workerd runtime, not Bun, so server code sticks to Web/Workers APIs.

There is one deploy, and there is no CORS or second host to manage.

## Quickstart

Requires [Bun](https://bun.sh) 1.4.5+ (`packageManager` pins it). Node 22+ must also be installed, because Vite's dev server, preview and Wrangler run on Node (see Bun compatibility below).

```bash
git clone https://github.com/dhruv575/boilerplate stacks && cd stacks
bun install
cp .dev.vars.example .dev.vars      # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
bun run db:migrate
bun run seed:demo                   # 10 demo publications, 60 articles, a few readers
bun run dev                         # http://localhost:5173
```

Sign in with `demo@stacks.local` / `stacks-demo`, or create an account with email and password (no setup needed). A GitHub button appears once you add `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` to `.dev.vars`.

Add more providers later (Google, Apple, …) in `src/server/auth.ts`. Password reset needs an email sender (Resend, SES, …); wire it into `emailAndPassword.sendResetPassword` when you have one.

To load the real catalog (1,000+ publications, which takes a few minutes; it fetches each `/feed` politely, 4 at a time):

```bash
bun run seed                # or: bun run seed --limit 50
```

## Commands

| Command              | What it does                                                           |
| -------------------- | ---------------------------------------------------------------------- |
| `bun run dev`        | Vite dev server with the Worker, local D1 and R2                       |
| `bun run build`      | Production build (`vite build` under Bun)                              |
| `bun run typecheck`  | Type-check the app, worker, tests, E2E and seed scripts                |
| `bun run test`       | `bun test`: API and unit tests against a real local D1 (Miniflare)     |
| `bun run check`      | Biome: lint, format and import order (`lint` and `format` also exist)  |
| `bun run e2e`        | Playwright against `vite preview` (mobile 390x664 dark, desktop light) |
| `bun run verify`     | typecheck, check, test, build and e2e. Run it before calling work done |
| `bun run db:migrate` | Apply migrations locally                                               |
| `bun run seed:demo`  | Demo readers on the real catalog, or the offline fixture (`--fixture`) |
| `bun run seed`       | Fetch every feed in `seed/publications.json` into local D1             |
| `bun run cf-typegen` | Regenerate binding types after editing `wrangler.jsonc`                |

E2E needs demo data (`bun run seed:demo`) and a browser: `bunx playwright install chromium` (on Windows it uses the installed Chrome).

### Bun compatibility (checked with Bun 1.4.5 on Windows; CI on Linux)

| Tool                                       | Runs on                | Why                                                                                                                                                                                |
| ------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| install, scripts, seed scripts, `bun test` | Bun                    | Works natively.                                                                                                                                                                    |
| `vite build`                               | Bun (`bunx --bun`)     | Works.                                                                                                                                                                             |
| `vite dev` and `vite preview`              | Node (`bunx vite`)     | With `--bun`, the Cloudflare Vite plugin can't reach Miniflare's workerd over its loopback (`ECONNREFUSED` at `__vite_plugin_cloudflare_get_export_types__`).                      |
| `wrangler`                                 | Node (`bunx wrangler`) | Wrangler ships for Node. Seed scripts run `wrangler.js` with the current Bun binary instead, because on Windows `bunx` resolves to a `.cmd` shim that refuses SQL containing `%`.  |
| R2 in `bun test`                           | in-memory stand-in     | Miniflare's proxy can't stream an R2 object body back into Bun (it hangs), so tests use a small map with the same `put/get/head/delete` surface. D1 is the real Miniflare binding. |
| Playwright runner                          | `bunx playwright`      | Works.                                                                                                                                                                             |

## Project layout

```
src/client/   React app: pages/, components/, ui/ (primitives), lib/, styles/tokens.css
src/server/   Hono app: app.ts, auth.ts, feeds.ts, cron.ts, db.ts, routes/
src/shared/   API types shared by both sides
migrations/   D1 SQL (Better Auth schema, app tables + FTS5)
seed/         publications.json, seed.ts, validate.ts, demo-data.ts, og-default.ts (Bun scripts)
test/         bun test: API and unit tests (harness.ts: Miniflare D1 + the Worker in-process)
e2e/          Playwright specs (mobile + desktop projects)
wrangler.jsonc  AGENTS.md  README.md
```

`AGENTS.md` explains the architecture, conventions, design rules and a step-by-step recipe for adding a feature. Point your coding agent at it.

## Deploy to Cloudflare

Live demo: **https://stacks.dhruv575.workers.dev** (Workers Free plan). It runs D1 `stacks-db`, R2 `stacks-covers` and a 6-hourly cron. Its database holds the full 1,038-publication catalog. The demo accounts are not created there because their password is public; sign up with email instead.

To deploy your own fork:

```bash
bunx wrangler login
bunx wrangler d1 create stacks-db           # put the printed database_id in wrangler.jsonc
bunx wrangler r2 bucket create stacks-covers
bunx wrangler d1 migrations apply DB --remote

bunx wrangler secret put BETTER_AUTH_SECRET   # openssl rand -base64 32
bunx wrangler secret put BETTER_AUTH_URL      # https://stacks.<you>.workers.dev (or your domain); also set PUBLIC_URL in wrangler.jsonc
bunx wrangler secret put GITHUB_CLIENT_ID     # optional
bunx wrangler secret put GITHUB_CLIENT_SECRET

bun run deploy
```

**GitHub sign-in (optional).** Create a GitHub OAuth app with callback `<BETTER_AUTH_URL>/api/auth/callback/github`; for local dev, a second app pointing at `http://localhost:5173`.

**Production data.** `bun run seed` writes to the local database only. To seed production, seed locally (`bun run seed`), export the content (`bunx wrangler d1 export DB --local --no-schema --table publication --table article --output seed/.generated/content.sql`), then run `bunx wrangler d1 execute DB --remote --file seed/.generated/content.sql`. That's how the live demo was loaded (15 MB, one import). After that, the cron keeps it fresh.

**Cover images.** `/api/img/:id?w=160|320|640|960|1456` returns display-sized WebP, and the client serves it through `srcset`/`sizes`. Substack-hosted covers (nearly all of them) are resized by Substack's public image CDN, which is free with no quota. Each size is stored once in R2.
Cloudflare Images (`cf.image`) was evaluated and is **off by default** (`IMAGE_TRANSFORMS="0"`):

- The Free plan allows 5,000 unique transformations a month. After that, new transformations fail with error 9422.
- Roughly 20k covers × 5 widths would exhaust that within days.
- The URL form (`/cdn-cgi/image/`) also needs a dashboard toggle (Images → Transformations) and an allowed-origins list for remote hosts.

If you set `IMAGE_TRANSFORMS="1"`, `cf.image` resizes only non-Substack covers and falls back to the original on error. `wrangler dev` applies a low-fidelity local mock. Check your plan's quota first.

**Share cards (Open Graph).** Every article, publication and profile has a 1200x630 card at `/og/a/:id.png`, `/og/p/:slug.png` and `/og/u/:handle.png`. The Worker renders it on first request with satori + resvg (WebAssembly; Geist from `public/og-fonts/`) and stores it in R2 under a key that hashes the card's data, so a new rating or post gives a new key. It is served with a day of caching. If a render fails (for example on the Free plan's CPU limit), the route redirects to the article cover, the publication logo or `/og.jpg`. Regenerate the default card `public/og.jpg` from real covers with `bun seed/og-default.ts` (dev server running).

Social apps cache cards. To refresh: Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) and LinkedIn's [Post Inspector](https://www.linkedin.com/post-inspector/) re-scrape on demand. X, Slack and iMessage cache per URL for days, so share the link with a throwaway query (`?v=2`) to get a fresh card.

**SEO.** Set `PUBLIC_URL` in `wrangler.jsonc` to your production origin. It drives canonical URLs, OG tags, robots.txt and the sitemap. The Worker serves `/robots.txt`, `/sitemap.xml`, `/sitemaps/*.xml` and `/llms.txt`, and injects per-route meta and JSON-LD into the HTML (see `.agents/skills/seo/SKILL.md`).

**Cron budget.** Each run polls 45 feeds, which fits the Free plan's subrequest limit. On the Paid plan, raise `REFRESH_LIMIT` in `src/server/cron.ts` so every publication is polled every 6 hours.

## Deploy from CI

`.github/workflows/ci.yml` runs on every push and pull request: frozen install, typecheck, `biome ci`, `bun test`, build, then Playwright (mobile + desktop) with the Chromium download cached. The Playwright report is uploaded when it fails. On a push to `master`, after that passes, the `deploy` job applies D1 migrations remotely and runs `wrangler deploy`. It needs two repository secrets and is skipped, with a notice, until they exist:

- `CLOUDFLARE_API_TOKEN`: use the "Edit Cloudflare Workers" template and add **Account › D1 › Edit** (for migrations). Create it at dash.cloudflare.com › My Profile › API Tokens.
- `CLOUDFLARE_ACCOUNT_ID`: shown in the Workers & Pages overview sidebar.

Add them with `gh secret set CLOUDFLARE_API_TOKEN` and `gh secret set CLOUDFLARE_ACCOUNT_ID`. Worker secrets (`BETTER_AUTH_SECRET` and so on) stay in Cloudflare (`bunx wrangler secret put`), not in GitHub.

## Agent skills

Recommended [skills.sh](https://skills.sh) installs for agents working on this repo:

```bash
bunx skills add cloudflare/skills
bunx skills add better-auth/skills
bunx skills add anthropics/skills --skill frontend-design
bunx skills add anthropics/skills --skill webapp-testing
bunx skills add vercel-labs/ui --skill ui-sdk
bunx skills add vercel-labs/agent-skills --skill react-best-practices
```

Repo skills in `.agents/skills/` (read by Codex and Claude Code): `web-responsiveness`, `react-design`, `seo`. Audits against them are in `docs/audit/`.

## About the seed list

`seed/publications.json` holds 1,038 real, active Substack publications. Every one serves Substack RSS at `/feed`, has posted since 2025-06-01, and, for hand-curated entries, has a feed title or author that matches the intended name. Tools, all of which only ever request `/feed` URLs (never substack.com pages, leaderboards or internal APIs):

- `bun seed/validate.ts candidates.json`: check candidates (`[{ "url", "name", "category" }]`) with concurrency 4 and a 10s timeout, and merge the survivors.
- `bun seed/discover.ts --out found.json`: list `*.substack.com` publications that the feeds you already have link to, then validate them.
- `bun seed/prune.ts --candidates cand*.json`: after `bun run seed`, drop inactive or mis-identified entries.

## License

See [LICENSE](./LICENSE).
