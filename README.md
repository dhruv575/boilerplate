# Starter

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/dhruv575/boilerplate)

## Start here (no coding needed)

1. **Fork** this repo on GitHub (or click **Use this template**), then clone it, or open it straight from GitHub.
2. **Open the folder in [Codex](https://openai.com/codex) or [Claude Code](https://claude.com/claude-code).**
3. **Say: "Let's set up this project."**

The agent follows [CUSTOMIZE.md](CUSTOMIZE.md): it asks what you want to build (three short rounds), helps you install the tools and sign in to GitHub and Cloudflare (you do the logins yourself), designs a look with you, builds your app milestone by milestone while checking its own work, and puts it live. Progress is saved in `.setup-state.json`, so you can stop and pick up later.

The app it starts from, Starter, is described below and in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What ships in the template

**A simple place to write.** Starter is a small blogging app you can deploy with one click and then turn into your own idea: people write long-form posts, publish them, and follow the writers they like. Accounts, an editor, drafts, a reading view, likes, comments, follows, search, RSS and share cards are here and working.

- **Accounts** with email + password (no setup) and optional GitHub; **author pages** at `/u/:handle` with avatars (uploaded to R2), bio, followers and following, and their published posts.
- **Posts**: title, subtitle, cover image (R2) and a Markdown body. A writing **editor** with live preview (side by side on desktop, Write | Preview on phones). **Drafts**, **publish now** or **schedule** for later; `/me` lists your drafts, scheduled and published posts.
- **Reading view** with serif long-form typography, author byline, published date and reading time. Markdown is rendered and sanitized on the server.
- **Likes** (a heart and a count) and flat **comments**.
- **Follows**; **Home** shows the newest post large, the latest posts, a "Following" tab for writers you follow, and writers to follow.
- **Search** over published posts (title, subtitle, body) and people (D1 full-text search, FTS5).
- **RSS** for the whole site (`/rss.xml`) and per author (`/u/:handle/rss.xml`), **share cards** for every post and author, and server-rendered SEO (titles, canonical URLs, JSON-LD, sitemaps).
- **One background job**: a Cron Trigger every 10 minutes that publishes scheduled posts.
- Dev-only **design canvas** (`/canvas`) and **schema canvas** (`/schema`).

**Full worked example:** [Stxcks](https://stxcks.cc) ([source](https://github.com/dhruv575/stxcks)), Goodreads for Substack, was built from an earlier, social-app version of this template.

**Stack:** one Cloudflare Worker serves server-rendered React 19 pages (React Router 8 framework mode via `@cloudflare/vite-plugin`, Vite 8) and a Hono API on `/api/*`. It also uses D1 with FTS5, R2 for avatars, cover images and share cards, a Cron Trigger, Better Auth 1.7 (email + password, optional GitHub), Tailwind v4 and Vercel's UI SDK primitives.

**Bun runs your tooling; Cloudflare runs your app.** Installs, scripts, demo data, unit tests (`bun test`), lint (oxlint), formatting (oxfmt) and E2E (Playwright) all go through Bun. In production the Worker runs on Cloudflare's workerd runtime, not Bun, so server code sticks to Web/Workers APIs.

There is one deploy, and there is no CORS or second host to manage.

## Quickstart

Requires [Bun](https://bun.sh) 1.4.5+ (`packageManager` pins it) and Node 22+. Node is needed for one thing only: `vite dev`/`vite preview` (and the Playwright web servers that start them), because under Bun the Cloudflare Vite plugin cannot reach Miniflare's workerd loopback (`ECONNREFUSED`, re-checked with Bun 1.4.5 and `@cloudflare/vite-plugin` 1.70.2). Everything else (install, build, typecheck, lint, format, tests, Wrangler) runs on Bun alone. Every dependency is pinned to an exact version.

```bash
git clone https://github.com/<you>/<your-repo> my-app && cd my-app
bun install
bun run setup      # writes .dev.vars, creates the local database, loads demo data
bun run dev        # http://localhost:5173
```

Sign in with `demo@example.com` / `starter-demo`, or create an account with email and password (no setup needed). A GitHub button appears once you fill in `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` in `.dev.vars`.

Add more providers later (Google, Apple, …) in `src/server/auth.ts`. Password reset needs an email sender (Resend, SES, …); wire it into `emailAndPassword.sendResetPassword` when you have one.

## Commands

| Command                | What it does                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `bun run dev`          | Vite dev server with the Worker, local D1 and R2                                   |
| `bun run build`        | Production build (`vite build` under Bun)                                          |
| `bun run typecheck`    | Type-check the app, worker, tests, E2E and seed scripts                            |
| `bun run test`         | `bun test`: API and unit tests against a real local D1 (Miniflare)                 |
| `bun run check`        | Fast gate per change: typecheck, oxfmt check, oxlint, unit tests                   |
| `bun run check:slow`   | Agent-docs links, canvas inventory, query plans and budgets, schema docs freshness |
| `bun run lint`         | oxlint only (`bun run format` rewrites with oxfmt)                                 |
| `bun run e2e`          | Playwright against `vite preview` (mobile 390x664 dark, desktop light)             |
| `bun run e2e:canvas`   | Playwright against `vite dev`: the dev-only design canvas at `/canvas`             |
| `bun run shots:canvas` | Screenshots of the whole canvas into `docs/design/canvas/`                         |
| `bun run verify`       | check + docs/canvas/query/schema checks, build, e2e. Before a milestone or deploy  |
| `bun run setup`        | First run: `.dev.vars`, local migrations, demo data                                |
| `bun run seed:demo`    | Reload the demo writers, posts, likes, comments and follows                        |
| `bun run db:migrate`   | Apply migrations locally                                                           |
| `bun run schema:docs`  | Regenerate `docs/schema.md` (Mermaid ERD); explore live at `/schema` in dev        |
| `bun run deploy`       | Build, apply migrations remotely, `wrangler deploy` (creates D1 + R2 on first run) |
| `bun run cf-typegen`   | Regenerate binding types after editing `wrangler.jsonc`                            |

E2E needs demo data (`bun run setup`) and a browser: `bunx playwright install chromium` (on Windows it uses the installed Chrome).

### Bun compatibility (checked with Bun 1.4.5 on Windows; CI on Linux)

| Tool                                       | Runs on            | Why                                                                                                                                                                                  |
| ------------------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| install, scripts, seed scripts, `bun test` | Bun                | Works natively.                                                                                                                                                                      |
| `vite build`                               | Bun (`bunx --bun`) | Works.                                                                                                                                                                               |
| `vite dev` and `vite preview`              | Node (`bunx vite`) | With `--bun`, the Cloudflare Vite plugin can't reach Miniflare's workerd over its loopback (`ECONNREFUSED` at `__vite_plugin_cloudflare_get_export_types__`).                        |
| `wrangler`                                 | Bun or Node        | `bun --bun wrangler` works. Seed scripts run `wrangler.js` with the current Bun binary instead, because on Windows `bunx` resolves to a `.cmd` shim that refuses SQL containing `%`. |
| R2 in `bun test`                           | in-memory stand-in | Miniflare's proxy can't stream an R2 object body back into Bun (it hangs), so tests use a small map with the same `put/get/head/delete` surface. D1 is the real Miniflare binding.   |
| Playwright runner                          | `bunx playwright`  | Works.                                                                                                                                                                               |

## Project layout

```
src/client/   React app: routes.ts, routes/, root.tsx, pages/, components/, ui/ (primitives), lib/, styles/tokens.css
src/server/   Worker entry (index.ts), Hono app (app.ts, routes/), pages.ts, auth.ts, db.ts, cron.ts, og*.ts, seo.ts
src/shared/   API types shared by both sides
migrations/   D1 SQL (Better Auth schema, app tables + FTS5 + counters)
seed/         demo-data.ts, seed-demo.ts, setup.ts, og-default.ts (Bun scripts)
test/         bun test: API and unit tests (harness.ts: Miniflare D1 + the Worker in-process)
e2e/          Playwright specs (mobile + desktop projects)
docs/         ARCHITECTURE.md, schema.md, design/
wrangler.jsonc  AGENTS.md  CUSTOMIZE.md  README.md  .setup-state.json
```

`AGENTS.md` is the general guide for coding agents (role, quality loop, skills, commands, deploy). App-specific architecture, conventions, design rules and the feature recipe are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). `CUSTOMIZE.md` is the first-run playbook.

## Make it yours and deploy

The usual path, with a coding agent doing the work:

1. On GitHub, click **Use this template** (or fork) and clone your copy.
2. `bun install && bun run setup && bun run dev`, then build your idea with your agent.
3. **Open [localhost:5173/canvas](http://localhost:5173/canvas) to make it yours.** The design canvas (dev only, never deployed) shows every screen and state on one board, phone and desktop side by side. Pick a preset or edit colors, font, radius, density and type size in the panel on the right; every screen updates live and contrast problems are flagged. **Save** writes your choices to `src/client/styles/tokens.css`. Ask your agent to run `bun run shots:canvas` and review the result.
4. Ask your agent to deploy. It follows [AGENTS.md › Deploying](AGENTS.md#deploying): the only thing it needs from you is a one-time `bunx wrangler login` (a browser sign-in to a free Cloudflare account). Then `bun run deploy` builds, creates the D1 database and R2 bucket on the first run, applies migrations and deploys the Worker.

That's the whole setup. There are no API tokens, secrets or environment variables to set: the auth secret is generated on first use and kept in D1 and URLs come from each request. A fresh deploy starts empty; the first people to sign up fill it.

**Custom domain.** If the domain is on your Cloudflare account, add `"routes": [{ "pattern": "example.com", "custom_domain": true }]` to `wrangler.jsonc` and run `bun run deploy` again. Cloudflare creates the DNS record and certificate. Add `www.example.com` the same way; the Worker redirects `www.` to the bare domain.

**Optional settings** (Worker secrets: `bunx wrangler secret put NAME`, or the dashboard under Worker › Settings › Variables and Secrets):

- `GITHUB_CLIENT_ID` + `GITHUB_CLIENT_SECRET`: GitHub sign-in.
- `PUBLIC_URL`: pin canonical URLs to one origin if you serve the app from several.
- `BETTER_AUTH_SECRET`: use your own signing secret instead of the generated one. Changing it signs everyone out.

**Or: one click, no terminal.** The **Deploy to Cloudflare** button at the top copies this repo into your GitHub, creates the database and bucket, builds with Bun and runs `bun run deploy`, then connects Workers Builds so every push to your main branch deploys again.

**GitHub sign-in (optional).** Create a GitHub OAuth app with callback `https://<your app>/api/auth/callback/github`; for local dev, a second app pointing at `http://localhost:5173`.

**Share cards (Open Graph).** Every post and profile has a 1200x630 card at `/og/p/:id.png` and `/og/u/:handle.png`. The Worker renders it on first request with satori + resvg (WebAssembly; Geist from `public/og-fonts/`) and stores it in R2 under a key that hashes the card's data, so an edited post or a new avatar gives a new key. It is served with a day of caching. If a render fails (for example on the Free plan's CPU limit), the route redirects to `/og.jpg`. Regenerate the default card with `bun seed/og-default.ts --name <Name> --tagline "<pitch>"`.

Social apps cache cards. To refresh: Facebook's [Sharing Debugger](https://developers.facebook.com/tools/debug/) and LinkedIn's [Post Inspector](https://www.linkedin.com/post-inspector/) re-scrape on demand. X, Slack and iMessage cache per URL for days, so share the link with a throwaway query (`?v=2`) to get a fresh card.

**SEO.** Canonical URLs, OG tags, robots.txt and the sitemap use the request origin (or the optional `PUBLIC_URL`). The origin drives canonical URLs, OG tags, robots.txt and the sitemap. The Worker serves `/robots.txt`, `/sitemap.xml`, `/sitemaps/*.xml`, `/llms.txt` and the RSS feeds (`/rss.xml`, `/u/:handle/rss.xml`); every page is server-rendered by React Router with its title, canonical, OG tags and JSON-LD from the route's `meta` export (see `.agents/skills/seo/SKILL.md`).

**Background job.** A Cron Trigger every 10 minutes publishes scheduled posts whose time has come (`src/server/cron.ts`): one indexed statement, well inside the Free plan's limits.

## CI

`.github/workflows/ci.yml` checks every push and pull request: frozen install, setup (demo data), `bun run check` (typecheck, format, lint, tests), `bun run check:slow`, build, then Playwright (mobile + desktop) with the Chromium download cached; the Playwright report is uploaded when it fails. It needs no secrets. Deploys are Workers Builds' job.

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

Repo skills in `.agents/skills/` (read by Codex and Claude Code): `ui`, `react-design`, `web-responsiveness`, `mobile-web`, `seo`, `optimizing-queries`.

## License

See [LICENSE](./LICENSE).
