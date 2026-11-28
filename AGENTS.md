# AGENTS.md

Guidance for coding agents (Codex, Claude Code, Cursor) working in this repo. Read it before you change anything.

## What this is

**Stxcks** is Goodreads for Substack articles: people rate articles 1–5, put them on a Want, Read or Shelved shelf, follow publications, and read everything on Substack itself. It is a boilerplate. The whole app is **one Cloudflare Worker** that serves the React SPA as static assets and the Hono API under `/api/*`.

We store **metadata only** (title, subtitle, link, date, an excerpt of up to 300 characters, cover URL, author). Never store article bodies and never scrape substack.com pages or internal APIs. The only way in is a publication's official RSS feed at `https://<publication>/feed`.

## Architecture

```
browser ──> Worker (wrangler.jsonc)
            ├─ assets (dist/client, SPA fallback)     ← src/client (React 19 + React Router + Tailwind v4 + UI SDK)
            └─ run_worker_first: /api/*  → Hono app   ← src/server/app.ts
                 ├─ /api/auth/*   Better Auth 1.7 (D1 passed directly)
                 ├─ /api/discover, /api/search, /api/categories/:name
                 ├─ /api/articles/:id (+ /rating, /shelf)
                 ├─ /api/publications (+ /:slug, /:slug/follow, POST add-by-URL)
                 ├─ /api/me/shelves, /api/me/following, /api/users/:handle
                 └─ /api/img/:articleId?w=   display-sized cover, cached in R2 per width
  everything else → src/server/seo.ts: HTML shell + injected meta/JSON-LD, robots.txt, sitemaps, llms.txt
            scheduled() every 6h → src/server/cron.ts → re-poll the stalest feeds
Bindings: DB (D1 + FTS5), BUCKET (R2), ASSETS
```

| Path                           | Purpose                                                                                                                                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/app.ts`            | Hono app: session middleware, route mounting, error handling                                                                                                                                             |
| `src/server/auth.ts`           | `createAuth(env)`: Better Auth with email/password (zero setup) and optional GitHub, plus the `handle` field                                                                                             |
| `src/server/feeds.ts`          | RSS parsing (no dependencies), URL normalization, `storeItems`, `refreshPublication`                                                                                                                     |
| `src/server/cron.ts`           | `refreshFeeds(env)`, called by `scheduled()`                                                                                                                                                             |
| `src/server/db.ts`             | `ARTICLE_SELECT` + `articles()` helper: every list of articles has the same shape                                                                                                                        |
| `src/server/routes/*`          | One file per area. Throw `HttpError`, call `requireUser(c)` for anything that needs auth                                                                                                                 |
| `src/shared/types.ts`          | API response types, shared by the server and the client. Change these first                                                                                                                              |
| `src/client/lib/api.ts`        | `api()` fetch wrapper, `useQuery(key)` over TanStack Query (30 s stale, 10 min gc), `prefetch`, `invalidate(prefix)`, `patchCache` (returns rollback)                                                    |
| `src/client/ui/`               | Our primitives. Pages import from here, never from `@ui-sdk/*` directly                                                                                                                                  |
| `src/client/components/`       | App components: Layout (header, tab bar, sheets), article rows and tiles, follow button                                                                                                                  |
| `src/client/pages/`            | One file per route; routes are registered in `src/client/main.tsx`                                                                                                                                       |
| `src/client/styles/tokens.css` | Design tokens (light and dark). `app.css` maps them to Tailwind and UI SDK variables                                                                                                                     |
| `migrations/`                  | D1 SQL. `0001_auth.sql` is the Better Auth schema; `0002_app.sql` holds the app tables, FTS5 and triggers                                                                                                |
| `seed/`                        | `publications.json` (validated, active feeds), `seed.ts`, `validate.ts` + `match.ts`, `discover.ts`, `prune.ts`, `demo-data.ts` (fixture + real-data demo), `og-default.ts`, `wrangler.ts` (Bun scripts) |
| `test/`                        | `bun test`. `harness.ts` provides a real Miniflare D1 (getPlatformProxy), applies migrations, stands in for R2 and exposes `dispatch()` into the Worker                                                  |
| `e2e/`                         | Playwright specs; projects `mobile` (390x664 dark) and `desktop` (light) against `vite preview`                                                                                                          |

## Commands

```bash
bun run dev          # Vite + Worker with local D1/R2 (http://localhost:5173)
bun run build        # production build (client + worker)
bun run typecheck    # tsc -b across app, worker, tests, e2e and seed scripts
bun run test         # bun test (Miniflare D1, Worker called in-process)
bun run check        # oxfmt check + oxlint (skill rules) + skill coverage + query plans/budgets (needs setup)
bun run lint         # oxlint only; bun run format fixes formatting (oxfmt)
bun run e2e          # Playwright, mobile + desktop (needs seed:demo data)
bun run e2e:canvas   # Playwright against the dev server: the design canvas (/canvas)
bun run shots:canvas # screenshots of the whole canvas into docs/design/canvas/
bun run verify       # all of the above. REQUIRED before claiming a task is done
bun run setup        # first run: .dev.vars + local migrations + demo data
bun run db:migrate   # apply migrations to the LOCAL D1
bun run seed:demo    # demo readers (real catalog) or the offline fixture (--fixture)
bun run seed         # fetch every feed in seed/publications.json into local D1 (takes several minutes)
bun run schema:docs  # regenerate docs/schema.md (Mermaid ERD + table reference) after a migration
bun run cf-typegen   # regenerate worker-configuration.d.ts after editing wrangler.jsonc
bun seed/validate.ts candidates.json   # check new candidate feeds, then merge them into publications.json
```

**Rule: run `bun run verify` and see it pass before you say a task is done.** If a step can't run (no browser, no network), say exactly which step you skipped and why.

Bun runs the tooling; the app runs on Cloudflare workerd. Keep server code to Web/Workers APIs (no `Bun.*` in `src/`). Vite dev/preview and Wrangler run on Node via `bunx` (see README › Bun compatibility).

Demo login after `seed:demo`: `demo@stxcks.local` / `stxcks-demo`.

Never run commands with `--remote`, `wrangler deploy` or `bun run deploy` unless the human asks you to deploy. Then follow **Deploying** below exactly.

**Zero-config rule.** A fresh deploy (`bun run deploy` on a new copy, or the Deploy to Cloudflare button) must work with no variables, secrets or manual steps. Never add a required env var or secret: derive it (request origin), generate and store it (`src/server/bootstrap.ts`, `app_meta`), or make it optional. Keep `wrangler.jsonc` free of account-specific values (no `database_id`, no URLs). New tables go in a migration; `bun run deploy` applies migrations remotely.

## Deploying

For the agent, when the human asks to deploy. The human only ever does step 1, once.

1. **Logged in?** Run `bunx wrangler whoami`. If it says you are not authenticated, stop and ask the human to run `bunx wrangler login` in their own terminal (it opens a browser to sign in to Cloudflare; a free account is enough). Don't ask for API tokens. If `whoami` lists several accounts, ask which one, then set `"account_id"` in `wrangler.jsonc` (or export `CLOUDFLARE_ACCOUNT_ID` for the commands).
2. **Pick names (first deploy of a new copy).** In `wrangler.jsonc`, `name` becomes `https://<name>.<subdomain>.workers.dev`, and `database_name` / `bucket_name` are created with those names. Rename them to the project's name if they are still the template defaults (`stxcks`, `stxcks-db`, `stxcks-covers`) and the human's account might already use them. Never add a `database_id`: Wrangler finds the database by name.
3. **Check:** on a fresh clone run `bun run setup` once (local database + demo data; E2E also needs a browser: `bunx playwright install chromium`), then `bun run verify` must pass.
4. **Deploy:** `bun run deploy`. It builds, applies migrations to the remote D1, then runs `wrangler deploy`. On the very first deploy Wrangler creates the D1 database and R2 bucket (you'll see "DB provisioned"); the script then migrates right after. Nothing else to configure: no secrets, no variables.
5. **Verify** with the URL Wrangler printed:
   - `curl -s <url>/api/health` returns ok
   - `curl -s <url>/api/discover` returns JSON; on a brand-new database `stats.publications` is 1,000+ after the first request and `stats.articles` grows within a minute or two (the library loads itself)
   - `curl -s <url>/a/1 | grep canonical` shows the deployed origin
   - sign up with a throwaway email (`POST /api/auth/sign-up/email` with an `origin` header equal to the URL), then delete that user (`bunx wrangler d1 execute DB --remote --command "DELETE FROM user WHERE email = '…'"`)
6. **Optional, full catalog now:** `bun run seed:remote` fetches every feed locally (a few minutes) and imports it. It refuses if the deployed database already has ratings.
7. **Custom domain** (the domain must be a zone on the same Cloudflare account): add to `wrangler.jsonc`

   ```jsonc
   "routes": [
     { "pattern": "example.com", "custom_domain": true },
     { "pattern": "www.example.com", "custom_domain": true } // optional; the Worker 301s www. to the bare domain
   ],
   "workers_dev": true, // keep the workers.dev URL too (optional)
   ```

   then `bun run format` (oxfmt formats `wrangler.jsonc` too; CI fails otherwise) and `bun run deploy`. Cloudflare creates the DNS records and certificates (can take a minute). Verify with `curl -sI https://example.com`; if your machine cached "not found" for a brand-new hostname, check through Cloudflare DNS instead: `curl -sI --doh-url https://1.1.1.1/dns-query https://www.example.com`. If a record for that hostname already exists in DNS, the deploy fails with a conflict: ask the human before deleting it.

Report the live URL to the human, plus anything that failed. Redeploy after changes with `bun run deploy` again; migrations are applied each time.

## Pulling template updates

A project made from this template ("Use this template" or a fork) can pull later improvements from it:

```bash
git remote add template https://github.com/dhruv575/boilerplate.git   # once
git fetch template
git merge template/master --allow-unrelated-histories   # --allow-unrelated-histories only the first time ("Use this template" copies have no shared history)
```

Resolve conflicts in favour of the project's own changes (its name, `wrangler.jsonc` routes and names, its features). On the first merge every file the project changed will conflict; take the template's version only where the project hadn't customised it. Then `bun install`, `bun run verify`, commit, and `bun run deploy` if the human wants it live.

## Friends

Request -> accept, mutual (Cosign's connect flow). One `friendship` row per unordered pair (`user_lo < user_hi`, enforced); decline, cancel and remove delete the row; asking someone who already asked you accepts. Sends are rate-limited (`FRIEND_REQUESTS_PER_DAY`). The badge counts pending incoming requests not yet seen; opening `/friends` marks them seen.

**Privacy choice:** ratings, notes and shelves are public (as before). A reader's friend **count and list are public** (`/u/:handle/friends`, noindex); requests (incoming/sent) are visible only to the people in them. Friend pages are never indexed.

## Auth

Email + password works with no setup. GitHub is the one optional provider, enabled only when `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` are set; the client reads `/api/config` to decide whether to show its button. Add more providers later (Google etc.) in `src/server/auth.ts` and `enabledProviders`. Password reset needs an email sender: add it later via `emailAndPassword.sendResetPassword`.

## Conventions

- TypeScript strict. No new runtime dependencies without a reason; the RSS parser is deliberately dependency-free.
- SQL is written by hand with `prepare().bind()`. Always bind values, never interpolate them. Time is stored as milliseconds since the epoch (`INTEGER`).
- New tables or columns go in a **new** migration file (`migrations/000N_name.sql`). Never edit an applied migration.
- API errors: `throw new HttpError(status, "Sentence-case message.")`. Validate input by hand at the top of the handler and return 422 for bad input.
- Auth: `c.get("user")` is `SessionUser | null`; `requireUser(c)` throws 401.
- Client data: `useQuery<T>("/path")` to read, `api()` to write, then `invalidate("/prefix")`. Update optimistically with `patchCache` and call its returned rollback on failure (see `components/shelf.ts`).
- Every page has a loading skeleton shaped like its loaded layout, plus an empty state.

## Tooling and lint

- **Oxc toolchain.** `oxlint` lints (`.oxlintrc.json`: correctness + suspicious, react, react-hooks, jsx-a11y, typescript, import, unicorn), `oxfmt` formats (`.oxfmtrc.json`, import sorting). No Biome, no Prettier, no ESLint.
- **Two JS plugins.** `@shadcn/lint` keeps the design system honest (no restyling primitives, tokens only, no arbitrary values or inline styles; dynamic values go through CSS custom properties: `style={{ "--pct": `${n}%` } as CSSProperties}` + `w-(--pct)`). `lint/stxcks-plugin` encodes the skill rules (35 rules, tests in `test/skills/lint-rules.test.ts`).
- **Lint errors cite skill rules: follow the message.** Each says what is wrong, why, the fix and the checklist id (e.g. `(mobile-web M5: .agents/skills/mobile-web/SKILL.md)`). Fix the code; do not disable. A disable is only for a deliberate exception and must carry its reason: `// oxlint-disable-next-line stxcks/<rule> -- <why this case is fine>`.
- **Coverage.** `lint/coverage.json` maps every skill checklist id to the lint rule, test (`test/skills/*.test.ts`, `e2e/skills/*.spec.ts`) or check script that enforces it; `scripts/check-skills.ts` (in `bun run check`) fails on an untagged or dangling item and prints the % automated per skill. A new checklist item needs a tag in the same change.
- **Queries.** `scripts/check-queries.ts` EXPLAINs every statement the endpoints run on the seeded local D1 and enforces `lint/query-budgets.json`; a new full scan of a large table must be fixed with an index or listed in `lint/query-allowlist.json` with a reason.
- Details and the Biome mapping: `docs/audit/lint.md`.

## Skills

Repo skills live in `.agents/skills/` (SKILL.md format; Codex and Claude Code read them). Load them before client work and audit against their checklists:

- `ui`: **load first for any UI work.** Find the owning component before building (`bun run ui:find <term>`), one component per pattern (owner and visitor see the same screen), variants not one-offs, no raw `<button>`/`<input>`/colors outside `src/client/ui`, the polish rules (hierarchy, action rows, empty states, headers, settings placement) and the screenshot ritual. Checklist U1–U30.
- `web-responsiveness`: actions feel instant (same-frame optimistic updates, tabs never refetch), Skullet skeletons through `ui/skeleton.tsx`, TanStack Query cache and instant Back, intent prefetch, optimistic updates with rollback, no layout shift, route splitting, 44 px targets, reduced motion.
- `react-design`: UI SDK only via `src/client/ui`, tokens only, Cosign visual rules, state and effect discipline, accessibility.
- `mobile-web`: native feel on phones. Inputs never remount while typing, synchronous focus for the iOS keyboard, 16px inputs, touch-action, sheets, safe areas and dvh, theme-color and manifest, motion, tab re-tap, version skew (missing chunk → 404 → one reload → "Stxcks was updated"). Checklist M1–M19.
- `seo`: Worker-injected head tags, canonical and slug policy, thin-page noindex, sitemaps, robots and AI crawlers, JSON-LD, OG cards. A new public route needs a `metaFor()` case and a `<Seo>`.
- `optimizing-queries`: every SQL change. D1 bills rows read (Free: 5M/day): bounded reads, EXPLAIN QUERY PLAN, no per-row subqueries, trigger-maintained counters, keyset pagination, batching, FTS5. Measure with `bun scripts/measure-queries.ts`. Checklist Q1–Q21.

Latest audits: `docs/audit/ui.md`, `docs/audit/responsiveness-and-react.md`, `docs/audit/mobile-web.md`, `docs/audit/seo.md`, `docs/audit/queries.md`.

## Design canvas

A dev-only board at **`/canvas`** (`bun run dev`): every screen and state rendered as real routes in phone (390x844) and desktop (1280x800) iframes, grouped in sections, plus the component sheet (`/canvas/components`). It is never in the production bundle: `main.tsx` imports `src/client/canvas/boot.tsx` behind `import.meta.env.DEV`, the Worker 404s `/canvas`, and `e2e/canvas-prod.spec.ts` checks the built assets.

- **Fixtures.** A frame loads its route with `?fixture=<name>` (`signed-out`, `signed-in`, `new-reader`, `rated`, `followed`, `no-results`, `onboarding`, `loading`, `error`). Fixture mode wraps `window.fetch` and answers `/api/*` from `src/client/canvas/fixtures.ts` (real response types, deterministic data), so no database is involved; `loading` never settles and `error` returns 500s. `&sheet=rate|note|signin|add-publication` opens a sheet by clicking its real trigger. `scripts/canvas-plugin.ts` (Vite, serve only) serves the SPA shell for canvas and fixture URLs and the tokens endpoint.
- **Screens:** `src/client/canvas/scenarios.ts`. **Components:** `src/client/canvas/registry.tsx` (variants, sizes, forced hover/focus/active via `data-pseudo`, disabled/loading via props); `bun run check` fails when a `ui/` or `components/` export or an inventory row is missing (ui U31).
- **Theme panel.** Colors (bg, ink, muted, surface, hairline, accent; light and dark), font, radius, density and type scale, four presets, light/dark/system, AA contrast warnings. Changes are broadcast to every frame (BroadcastChannel). **Save** validates and rewrites only `src/client/styles/tokens.css`; **Reset** reloads it; **Copy CSS** copies the override block.

**How agents use it** for any visual or theming change:

1. Change tokens (panel + Save, or edit `tokens.css` directly). Prefer a token over a component change.
2. `bun run shots:canvas` writes `docs/design/canvas/` (`board.png`, `section-<id>.png`, `theme-panel.png`, `preset-<id>.png`). It reuses a dev server on :5174 or starts one.
3. Look at the images against the ui skill checklist (U1–U31) at both widths and in light and dark, fix, repeat.
4. `bun run e2e:canvas` (part of `verify`) fails on a frame with console errors or horizontal overflow, if a theme change doesn't reach the frames, or if Save doesn't round-trip.

## Images

`<Cover sizes=…>` renders `srcset` over `/api/img/:id?w=160|320|640|960|1456`. The proxy asks Substack's public image CDN for that width as WebP (free, no quota) and stores each size in R2. Pass `priority` only on the page's LCP image.

We keep R2 because:

- Substack's CDN is hit once per id and width, not per view, so we don't hotlink.
- Covers survive upstream deletions.
- Responses come from our own origin with an immutable cache.

Cloudflare Images (`cf.image`) is wired up but off (`IMAGE_TRANSFORMS`). The Free plan has 5,000 unique transformations a month, so it's used only for non-Substack hosts when enabled. Details are in README.

## Design rules (condensed from Cosign `design.md` and tokens)

- **Tokens only.** Use `bg-bg`, `text-fg`, `text-muted`, `border-line`, `bg-surface`, `text-accent`, `text-new` and so on. Never hard-code colors in components; the generated-cover palette in `ui/Cover.tsx` is the one exception.
- **Light theme** (default): white, `#171717` ink, `#737373` muted, `#e5e5e5` hairlines. Blue `#2563eb` is the only accent, for links and primary actions.
- **Dark theme**: warm charcoal `#101012` background, `#242428` surface, `#F2F2EF` ink, `#A4A4A0` muted, `#343434` lines. Amber `#E3BC80` is used **only** for "New".
- The theme follows the system; the header toggle forces one (`data-theme` on `<html>`).
- **Typography**: Geist. Tight negative tracking on large text (`tracking-[-0.04em]` on h1). Tabular numbers (`.num`) for ratings and counts.
- **No** shadows (except dialogs and popovers), gradients, glass, uppercase eyebrows, overlines, or tagline subtitles under headings. Labels are sentence case. Name buttons by their result: "Rate", "Save for later", "Follow", "Add publication".
- **Rows, not heavy cards**: cover thumbnail, title, then publication | date | ★ 4.2, with a hairline between rows.
- **Separators**: inline metadata is separated by a vertical bar, never a middle dot or bullet. In JSX use `<Sep />` (`ui/primitives.tsx`: muted, even spacing, `aria-hidden`); in plain strings (titles, OG cards, server SEO text, llms.txt) use `" | "` ("Stxcks | What's worth reading"). The `stxcks/no-dot-separator` lint rule fails on `·`/`•` in code; `test/skills/static-skills.test.ts` covers CSS, HTML and `public/`.
- **Toasts** (`ui/Toaster.tsx`, `notify()`) only for errors, undo and effects the user can't see ("Link copied"). If the result of an action is visible on screen, don't toast it.
- **Sheets** for short tasks (rate, note) are **inset floating cards** on phones (`Sheet card`: 10px from the edges, 30px corners, title row with a close X, above the keyboard); longer forms use the full-width drawer. Both slide up from the bottom on phones (UI SDK Drawer spring, backdrop fades) and slide down on dismiss; desktop dialogs scale 0.97 to 1 with a fade (200ms) and close instantly. `ui/Sheet.tsx` mounts closed and opens on the next frame, because the SDK skips the entrance for a popup that is open on its first render.
- **Pills** for filters and tabs, with an animated active indicator (`PillTabs`, `Segmented`).
- **Motion**: one easing, `cubic-bezier(0.2,0,0,1)` (`ease-out` in Tailwind, `--ease` in CSS), 150–250ms, press scale 0.96 (`.press`). Respect `prefers-reduced-motion`. No decorative entrance animations.
- **Layout**: 1120px content shell (`.shell`); the header aligns to the same shell. On mobile there is a bottom tab bar (Discover / Search / Shelves / Me), touch targets are at least 44px, and the rating UI opens in a card sheet. Article action row: Rate, Read, Save for later, Share. Save for later is a bookmark independent of Read (`shelf.saved_at`); rating marks Read.
- **Rating feel** mirrors Cosign's cosign and connect flow: labels stay put while busy, optimistic updates roll back on failure, a drawn check confirms, stars pop, and numbers tick. The sheet confirms, then closes after 1.2s. See `docs/design/rating-interaction.md` and `src/client/ui/motion.tsx` (`motion` library). Green `--success` is used only for confirmations.
- **Generated covers**: an article without an image gets a flat shape and color derived from a hash of its publication name (`GeneratedCover`), so it stays consistent per publication.

## UI SDK notes

`@ui-sdk/react` and `@ui-sdk/core` are pinned to exact beta versions. We use Dialog, Drawer, Rating, SegmentedControl, Tabs, Avatar and Input (toasts are our own, `ui/Toaster.tsx`), each wrapped in `src/client/ui/`. `@ui-sdk/core/web.css` is a full default theme: `app.css` maps its `--ui-*` variables to our tokens and overrides its global `a` styles, the rating star mask and the tab underline. When you add an SDK component, check its `data-slot` rules in `node_modules/@ui-sdk/core/dist/web.css`, then override them in the `@layer components` block in `app.css`. The component docs ship in `node_modules/@ui-sdk/react/docs/components/*.md`.

## How to add a feature (recipe)

Example: "reading lists" that readers can name and share.

1. **Schema**: add `migrations/0003_lists.sql` (`CREATE TABLE list (...)`, indexes). Run `bun run db:migrate`.
2. **Types**: add the response shapes to `src/shared/types.ts`.
3. **API**: create `src/server/routes/lists.ts` with a `new Hono<AppEnv>()`, use `requireUser`, `HttpError` and `articles(db, userId, tail, ...params)` for article lists. Mount it in `src/server/app.ts` (`app.route("/lists", listRoutes)`).
4. **Tests**: add `test/lists.test.ts`. Use `seedDemo()`, `signUp()` and `call()` from `test/helpers.ts`. Cover the 401 when signed out, 422 validation and the happy path. Then `bun run test`.
5. **UI**: add `src/client/pages/Lists.tsx` using `useQuery`, a `MeasuredSkeleton` over the real rows with samples, and an empty state. Register it as a `lazy` route in `src/client/main.tsx` and link to it from `components/Layout.tsx` (both the header pills and the mobile tab bar, if it's primary).
6. **Primitives**: if you need a new control, wrap the UI SDK component in `src/client/ui/` and style it with tokens.
7. **Verify**: run `bun run verify` (typecheck, check, tests, build, E2E), then check it in `bun run dev` at desktop width and at 390px in dark mode.

## Schema canvas

Dev only: `/schema` in `bun run dev` (never in the production bundle; the Worker 404s it). A pannable ERD of the **real local D1**: tables grouped by domain, FK edges with cardinality, triggers and FTS5 links as dashed edges, row counts and sizes. Click a table or column for indexes, triggers, 20 sample rows and the server queries touching it (`file:line`, `EXPLAIN QUERY PLAN`, scans flagged, rows read from the last `bun run check:queries`). The timeline steps through `migrations/`, highlighting what each added. Drag cards to arrange; positions save to `src/client/schema/layout.json` (commit it). Code: `src/client/schema/`, `scripts/vite-schema-plugin.ts`, `scripts/lib/schema.ts`.

Schema change: write the migration, `bun run db:migrate`, check `/schema`, then `bun run schema:docs` (regenerates `docs/schema.md`; `bun run check` fails while it is stale) and commit. `bun run shots:schema` refreshes `docs/design/schema/`.

## Freshness and limits

The cron polls `REFRESH_LIMIT` (45) of the stalest publications every 6 hours, which stays inside the Workers Free plan's subrequest budget. For the full catalog, raise the limit on the Paid plan or run the cron more often. Cover images are fetched lazily on first view and cached in R2 under `covers/<articleId>`.
