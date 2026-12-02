# Architecture (template core: Starter)

Project-specific detail moved out of [AGENTS.md](../AGENTS.md). It describes the app as it ships in the template: **Starter**, a simple place to write (a small blogging app). When you turn this into your own app, update this file as the architecture changes; AGENTS.md stays general.

## What this is

People sign up, write long-form **posts** (title, subtitle, cover image, Markdown body) in an editor with a live preview, keep them as **drafts**, then **publish** now or **schedule** them. Readers get a reading view with good typography (byline, date, reading time), **like** posts (a heart and a count), leave flat **comments**, **follow** writers and **search** everything published. Home shows the newest post large, the latest posts, a Following tab and writers to follow. Every post and author has a share card and an RSS feed (sitewide and per author).

It is deliberately the smallest blog core that most writing ideas map onto: rename `post` to your content type (issue, recipe, essay, changelog entry), add its fields, and keep the rest. The whole app is **one Cloudflare Worker**: React Router in framework mode server-renders every page (real HTML with data, title, canonical and share-card tags in the first response), the Hono API answers `/api/*`, and static assets are served before the Worker runs.

## Architecture

```
browser ──> static assets (build/client: hashed JS/CSS, favicon, og.jpg)   served before the Worker
        └─> Worker src/server/index.ts (wrangler.jsonc, built by @cloudflare/vite-plugin)
            ├─ /assets/*  → plain 404 (a deleted chunk after a deploy, never a page)
            ├─ /api/*     → Hono app   ← src/server/app.ts
                 ├─ /api/auth/*   Better Auth 1.7 (D1 passed directly)
                 ├─ /api/feed, /api/search
                 ├─ /api/posts (+ /:id, /:id/publish, /:id/unpublish, /:id/cover, /:id/like, /:id/comments)
                 ├─ /api/users/:handle (+ /follow, /followers, /following), /api/me/posts
                 └─ /api/me/profile, /api/me/avatar, /api/avatars/:uid/:ver, /api/handles/:handle
            ├─ /robots.txt, /sitemap.xml, /sitemaps/*, /llms.txt, /rss.xml, /u/:handle/rss.xml, /og/*
            │                                                    → Hono (src/server/seo.ts, og.ts)
            └─ every other path → React Router SSR (src/client/routes.ts; root.tsx is the document)
                 each route module: loader → src/server/pages.ts (SEO from D1 + the page's API data, in-process)
                                    meta → head tags; clientLoader → instant client navigation
            scheduled() every 10 min → src/server/cron.ts → publish scheduled posts
Bindings: DB (D1 + FTS5), BUCKET (R2), ASSETS
```

| Path                           | Purpose                                                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/server/app.ts`            | Hono app: session middleware, route mounting, error handling                                                                                            |
| `src/server/auth.ts`           | `createAuth(env)`: Better Auth with email/password (zero setup) and optional GitHub, plus the `handle` and `bio` fields                                 |
| `src/server/db.ts`             | `POST_SELECT` + `posts()`: every list has the same card shape; `PUBLISHED` is the public-post filter                                                    |
| `src/server/routes/*`          | One file per area (`posts`, `feed`, `people`, `profile`). Throw `HttpError`, call `requireUser(c)` for anything that needs auth                         |
| `src/shared/markdown.ts`       | The safe Markdown renderer (server: reading view and RSS; browser: editor preview), `plainText`, `readingMinutes`                                       |
| `src/server/cron.ts`           | `publishScheduled(env)`, the background job, called by `scheduled()`                                                                                    |
| `src/server/og*.ts`            | Share cards: layouts (`og-cards.ts`), satori + resvg rendering (`og-render.ts`), routes and R2 caching (`og.ts`)                                        |
| `src/shared/types.ts`          | API response types, shared by the server and the client. Change these first                                                                             |
| `src/client/lib/api.ts`        | `api()` fetch wrapper, `useQuery(key)` over TanStack Query (30 s stale, 10 min gc), `prefetch`, `invalidate(prefix)`, `patchCache` (returns rollback)   |
| `src/client/ui/`               | Our primitives. Pages import from here, never from `@ui-sdk/*` directly                                                                                 |
| `src/client/components/`       | App components: Layout (header, tab bar, sheets), post rows and the lead post, follow button, profile header                                            |
| `src/client/routes.ts`         | Route config. `routes/*.tsx` are the route modules (loader, clientLoader, meta, headers) that render `pages/*`; `root.tsx` is the HTML document         |
| `src/client/pages/`            | Page components (one or more per file), rendered by route modules                                                                                       |
| `src/server/pages.ts`          | The server half of every page loader: `metaFor()` SEO plus the page's API response, fetched in-process from Hono with the visitor's cookie              |
| `src/client/styles/tokens.css` | Design tokens (light and dark). `app.css` maps them to Tailwind and UI SDK variables                                                                    |
| `migrations/`                  | D1 SQL. `0001_auth.sql` is the Better Auth schema (+ `handle`, `bio`); `0002_app.sql` holds the app tables, FTS5, counters and triggers                 |
| `seed/`                        | `demo-posts.ts` (the demo writers and their posts), `demo-data.ts` (likes, comments, follows; the SQL), `seed-demo.ts`, `setup.ts`, `og-default.ts`     |
| `test/`                        | `bun test`. `harness.ts` provides a real Miniflare D1 (getPlatformProxy), applies migrations, stands in for R2 and exposes `dispatch()` into the Worker |
| `e2e/`                         | Playwright specs; projects `mobile` (390x664 dark) and `desktop` (light) against `vite preview`                                                         |

### Data model

See [schema.md](schema.md) (generated) for every column. In short:

- `user` (Better Auth) + `handle`, `bio`. Avatars live in R2 under `avatars/<userId>/<ver>`.
- `post`: `user_id`, `title` (1 to 120), `subtitle` (up to 200), `body` (Markdown, up to 100,000), `cover_key` (R2 `posts/<id>/<ver>`), `status` (`draft`, `scheduled`, `published`), `published_at` (the scheduled time while scheduled), `reading_minutes` (computed on save), `like_count`/`comment_count` (kept by triggers). `post_fts` (FTS5) indexes title, subtitle and body; every public query filters `status = 'published'`.
- `post_like`: one heart per person per post. `comment`: flat comments (up to 2,000 characters); the commenter or the post's author can delete one.
- `follow`: person follows person.
- `app_meta`: the generated auth secret and the last cron run.

Drafts and scheduled posts are visible to their author only (`GET /api/posts/:id` is a 404 for anyone else, and the page is `noindex`).

## Rendering and data (React Router framework mode)

Every page is server-rendered on the Worker, then hydrated. One route module per page in `src/client/routes/`:

```tsx
const key = (p: Params) => `/posts/${p.id}`; // the page's API path = its TanStack Query key
export const loader = pageLoader(key); // server: SEO + data (src/server/pages.ts)
export const clientLoader = clientPage(key); // browser navigation: prefetch, never block
export const meta = pageMeta; // PageMeta -> title, description, canonical, robots, OG, JSON-LD
export const headers = pageHeaders; // status, x-robots-tag, cache-control from the loader
export default function Route() {
  useSeed(useLoaderData<PageData>()); // put the server data into the query cache
  return <Post />; // the page reads it with useQuery, exactly as on client navigations
}
```

- **First request** (and crawlers): the loader asks the Worker (`pageContext`, set in `src/server/index.ts`) for `metaFor(path)` and the page's API response (Hono called in-process with the visitor's cookie). The page renders with real data; `meta` emits the tags. Missing entities return 404 with `noindex`. Signed-in HTML is `private, no-store`; signed-out HTML is `public, max-age=0, must-revalidate`.
- **Client navigation**: `clientLoader` starts the TanStack Query fetch and returns at once, so pages show their skeleton then data as before (hover prefetch still warms the cache). `<Seo>` owns the head tags then; it renders nothing while server meta is showing.
- **TanStack Query stays the data layer**: `useQuery` reads, `api()` writes, `patchCache` updates optimistically with rollback, `invalidate()` refetches. The server render uses a fresh `QueryClient` per request (`root.tsx`); the browser keeps one module cache.
- **SEO** lives in `src/server/seo.ts` (`metaFor`, indexability rules shared with the sitemaps) and `src/shared/page.ts` (`metaTags`). Share cards are Hono routes (`/og/*`).
- Pages must render on the server: no `window`/`document`/`localStorage` during render (read them in effects or event handlers; `useSyncExternalStore` needs a server snapshot).

## Local data

```bash
bun run setup        # .dev.vars, local migrations, demo data
bun run seed:demo    # reload the demo data (wipes app tables)
```

Demo login: `demo@example.com` / `starter-demo` (handle `demo`, one published post and one draft). The demo data (six writers, about twenty long-form posts with headings, lists, quotes and code, plus likes, comments and follows) is fictional; it exists so every screen has content in development, tests and screenshots. Production starts empty (the deployed template demo loads it on purpose).

Bun runs the tooling; the app runs on Cloudflare workerd. Keep server code to Web/Workers APIs (no `Bun.*` in `src/`).

Never run commands with `--remote`, `wrangler deploy` or `bun run deploy` unless the human asks you to deploy. Then follow **Deploying** in AGENTS.md exactly.

**Zero-config rule.** A fresh deploy (`bun run deploy` on a new copy, or the Deploy to Cloudflare button) must work with no variables, secrets or manual steps. Never add a required env var or secret: derive it (request origin), generate and store it (`src/server/bootstrap.ts`, `app_meta`), or make it optional. Keep `wrangler.jsonc` free of account-specific values (no `database_id`, no URLs). New tables go in a migration; `bun run deploy` applies migrations remotely.

## Deploy checks for this app

After `bun run deploy`, verify with the URL Wrangler printed:

- `curl -s <url>/api/health` returns ok
- `curl -s <url>/api/feed` returns JSON (empty lists on a brand-new database)
- `curl -s <url>/rss.xml` returns RSS
- sign up with a throwaway email (`POST /api/auth/sign-up/email` with an `origin` header equal to the URL), create a post (`POST /api/posts`) and publish it (`POST /api/posts/<id>/publish`), check `curl -s <url>/p/<id> | grep canonical` shows the deployed origin, then delete that user (`bunx wrangler d1 execute DB --remote --command "DELETE FROM user WHERE email = '…'"`; their posts cascade)

On the very first deploy Wrangler creates the D1 database and R2 bucket (you'll see "DB provisioned"); the script then migrates right after. If `whoami` lists several accounts, ask which one, then set `"account_id"` in `wrangler.jsonc` (or export `CLOUDFLARE_ACCOUNT_ID`). In `wrangler.jsonc`, `name` becomes `https://<name>.<subdomain>.workers.dev`; rename `name`, `database_name` and `bucket_name` from the template defaults (`starter`, `starter-db`, `starter-files`) on a new copy. Never add a `database_id`.

### Custom domain

The domain must be a zone on the same Cloudflare account. Add to `wrangler.jsonc`:

```jsonc
"routes": [
  { "pattern": "example.com", "custom_domain": true },
  { "pattern": "www.example.com", "custom_domain": true } // optional; the Worker 301s www. to the bare domain
],
"workers_dev": true, // keep the workers.dev URL too (optional)
```

then `bun run format` (oxfmt formats `wrangler.jsonc` too; CI fails otherwise) and `bun run deploy`. Cloudflare creates the DNS records and certificates (can take a minute). Verify with `curl -sI https://example.com`; if your machine cached "not found" for a brand-new hostname, check through Cloudflare DNS instead: `curl -sI --doh-url https://1.1.1.1/dns-query https://www.example.com`. If a record for that hostname already exists in DNS, the deploy fails with a conflict: ask the human before deleting it.

### Staging (later, not built)

A staging copy is possible when the project needs one: an `env.staging` block in `wrangler.jsonc` with its own `name`, D1 database and R2 bucket (bindings are not inherited across environments), deployed with `wrangler deploy --env staging` and migrated with `--env staging --remote`. Not set up in this template; add it only when there is a reason to.

## Auth

Email + password works with no setup. Sign-up (5/min) and sign-in (10/min) are rate limited per IP by Workers Rate Limiting bindings (`ratelimits` in `wrangler.jsonc`, `src/server/rate-limit.ts`); a 429's `message` shows in the sign-in sheet. GitHub is the one optional provider, enabled only when `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` are set; the client reads `/api/config` to decide whether to show its button. Add more providers later (Google etc.) in `src/server/auth.ts` and `enabledProviders`. Password reset needs an email sender: add it later via `emailAndPassword.sendResetPassword`. New accounts get a unique generated `handle` (editable in Account › Edit profile).

## Background job

`wrangler.jsonc` `triggers.crons` runs `scheduled()` every 10 minutes, which calls `publishScheduled(env)` (`src/server/cron.ts`): every post with `status = 'scheduled'` and `published_at <= now` becomes `published`. One statement over the index `post_status_published_idx`, whatever the table size. A scheduled post therefore goes live up to 10 minutes after its time. Copy this shape for your own jobs: idempotent, bounded, and safe to run twice.

## Markdown and the editor

Post bodies are Markdown. `src/shared/markdown.ts` renders the subset a blog needs (headings, emphasis, links, images, lists, quotes, fenced code, rules) and is safe by construction: all text is escaped, raw HTML shows as text, only known tags are emitted and URLs must be http(s), mailto, same-origin or `#`. The server renders `PostDetail.html` and the RSS `content:encoded`; the editor runs the same function for its live preview. Reading typography is the `.prose` class in `app.css` (a serif for body text, the UI sans for headings). Swap in a full Markdown library only together with a real HTML sanitizer.

## Images

Avatars and cover images are uploaded as raw bodies (`PUT /api/me/avatar`, `PUT /api/posts/:id/cover`; WebP, JPEG or PNG up to 2 MB, magic bytes checked), stored in R2 under a versioned key and served from our origin with an immutable cache (`/api/avatars/:uid/:ver`, `/api/posts/:id/cover/:ver`). A new upload gets a new key; the old object is deleted in the background. Posts without a cover show a generated one on Home's lead (flat shape and color from a hash of the title) and no thumbnail in lists.

**Share cards (Open Graph).** Every published post and every author has a 1200x630 card at `/og/p/:id.png` and `/og/u/:handle.png`, rendered on first request with satori + resvg (WebAssembly; Geist from `public/og-fonts/`) and stored in R2 under a key that hashes the card's data, so an edited post or a new avatar gives a new key. JPEG/PNG images are drawn into the card; WebP uploads (satori can't decode them) fall back to a generated tone. If a render fails (for example on the Free plan's CPU limit), the route redirects to `/og.jpg` (regenerate it with `bun seed/og-default.ts`).

## Conventions

- TypeScript strict. No new runtime dependencies without a reason.
- SQL is written by hand with `prepare().bind()`. Always bind values, never interpolate them. Time is stored as milliseconds since the epoch (`INTEGER`).
- New tables or columns go in a **new** migration file (`migrations/000N_name.sql`). Never edit an applied migration.
- API errors: `throw new HttpError(status, "Sentence-case message.")`. Validate input by hand at the top of the handler and return 422 for bad input; 403 when someone else owns the thing.
- Auth: `c.get("user")` is `SessionUser | null`; `requireUser(c)` throws 401.
- Client data: `useQuery<T>("/path")` to read, `api()` to write, then `invalidate("/prefix")`. Update optimistically with `patchCache` and call its returned rollback on failure.
- Every page has a loading skeleton shaped like its loaded layout, plus an empty state.

## Tooling and lint

- **Oxc toolchain.** `oxlint` lints (`.oxlintrc.json`: correctness + suspicious, react, react-hooks, jsx-a11y, typescript, import, unicorn), `oxfmt` formats (`.oxfmtrc.json`, import sorting). No Biome, no Prettier, no ESLint.
- **Two JS plugins.** `@shadcn/lint` keeps the design system honest (no restyling primitives, tokens only, no arbitrary values or inline styles; dynamic values go through CSS custom properties: `style={{ "--pct": `${n}%` } as CSSProperties}` + `w-(--pct)`). `lint/app-plugin` encodes the skill rules (tests in `test/skills/lint-rules.test.ts`).
- **Lint errors cite skill rules: follow the message.** Each says what is wrong, why, the fix and the checklist id (e.g. `(mobile-web M5: .agents/skills/mobile-web/SKILL.md)`). Fix the code; do not disable. A disable is only for a deliberate exception and must carry its reason: `// oxlint-disable-next-line app/<rule> -- <why this case is fine>`.
- **Queries.** `scripts/check-queries.ts` EXPLAINs every statement the endpoints run on the seeded local D1 and enforces `lint/query-budgets.json`; a new full scan of a large table must be fixed with an index or listed in `lint/query-allowlist.json` with a reason.

## Design canvas

A dev-only board at **`/canvas`** (`bun run dev`): every screen and state rendered as real routes in phone (390x844) and desktop (1280x800) iframes, grouped in sections, plus the component sheet (`/canvas/components`). It is never in the production bundle: `/canvas*` and `/schema` are added to `src/client/routes.ts` only in development (client-only route modules under `routes/dev/`), `entry.client.tsx` imports `src/client/canvas/boot.tsx` behind `import.meta.env.DEV`, production 404s `/canvas`, and `e2e/canvas-prod.spec.ts` checks the built assets.

- **Fixtures.** A frame loads its route with `?fixture=<name>`. Fixture mode wraps `window.fetch` and answers `/api/*` from `src/client/canvas/fixtures.ts` (real response types, deterministic data), so no database is involved; `loading` never settles and `error` returns 500s. `&sheet=…` opens a sheet by clicking its real trigger. Page loaders skip server data for fixture URLs (dev only), so frames render from fixtures after hydration. `scripts/canvas-plugin.ts` (Vite, serve only) serves the tokens endpoint.
- **Screens:** `src/client/canvas/scenarios.ts`. **Components:** `src/client/canvas/registry.tsx` (variants, sizes, forced hover/focus/active via `data-pseudo`, disabled/loading via props); `bun run check:slow` fails when a `ui/` or `components/` export or an inventory row is missing (ui U31).
- **Theme panel.** Colors (bg, ink, muted, surface, hairline, accent; light and dark), font, radius, density and type scale, four presets, light/dark/system, AA contrast warnings. Changes are broadcast to every frame (BroadcastChannel). **Save** validates and rewrites only `src/client/styles/tokens.css`; **Reset** reloads it; **Copy CSS** copies the override block.

**How agents use it** for any visual or theming change:

1. Change tokens (panel + Save, or edit `tokens.css` directly). Prefer a token over a component change.
2. `bun run shots:canvas` writes `docs/design/canvas/` (`board.png`, `section-<id>.png`, `theme-panel.png`, `preset-<id>.png`). It reuses a dev server on :5174 or starts one.
3. Look at the images against the ui skill checklist at both widths and in light and dark, fix, repeat.
4. `bun run e2e:canvas` (part of `verify`) fails on a frame with console errors or horizontal overflow, if a theme change doesn't reach the frames, or if Save doesn't round-trip.

## Design rules

- **Tokens only.** Use `bg-bg`, `text-fg`, `text-muted`, `border-line`, `bg-surface`, `text-accent`, `text-new` and so on. Never hard-code colors in components; the generated-cover palette in `ui/Cover.tsx` is the one exception.
- **Light theme** (default): white, `#171717` ink, `#737373` muted, `#e5e5e5` hairlines. Blue `#2563eb` is the only accent, for links and primary actions.
- **Dark theme**: warm charcoal `#101012` background, `#242428` surface, `#F2F2EF` ink, `#A4A4A0` muted, `#343434` lines.
- The theme follows the system; the header toggle forces one (`data-theme` on `<html>`).
- **Typography**: Geist. Tight negative tracking on large text. Tabular numbers (`.num`) for counts.
- **No** shadows (except dialogs and popovers), gradients, glass, uppercase eyebrows, overlines, or tagline subtitles under headings. Labels are sentence case. Name buttons by their result: "Rate", "Save", "Follow", "Publish".
- **Rows, not heavy cards**: image thumbnail, title, then author | date | ★ 4.2, with a hairline between rows.
- **Separators**: inline metadata is separated by a vertical bar, never a middle dot or bullet. In JSX use `<Sep />` (`ui/primitives.tsx`); in plain strings (titles, OG cards, server SEO text) use `" | "`. The `app/no-dot-separator` lint rule fails on `·`/`•` in code; `test/skills/static-skills.test.ts` covers CSS, HTML and `public/`.
- **Toasts** (`ui/Toaster.tsx`, `notify()`) only for errors, undo and effects the user can't see ("Link copied"). If the result of an action is visible on screen, don't toast it.
- **Sheets** for short tasks (sign in, sign up) are **inset floating cards** on phones; longer forms use the full-width drawer. Desktop dialogs scale 0.97 to 1 with a fade (200ms).
- **Pills** for filters and tabs, with an animated active indicator (`PillTabs`, `Segmented`).
- **Motion**: one easing, `cubic-bezier(0.2,0,0,1)`, 150–250ms, press scale 0.96 (`.press`). Respect `prefers-reduced-motion`. No decorative entrance animations.
- **Layout**: 1120px content shell (`.shell`). On mobile there is a bottom tab bar (Home / Search / Write / Me), touch targets are at least 44px.
- **Interaction feel**: labels stay put while busy, optimistic updates (likes, follows) roll back on failure, a drawn check confirms, and numbers tick (`src/client/ui/motion.tsx`). Green `--success` is used only for confirmations.

## UI SDK notes

`@ui-sdk/react` and `@ui-sdk/core` are pinned to exact beta versions. We use Dialog, Drawer, SegmentedControl, Tabs, Avatar and Input (toasts are our own, `ui/Toaster.tsx`), each wrapped in `src/client/ui/`. `@ui-sdk/core/web.css` is a full default theme: `app.css` maps its `--ui-*` variables to our tokens and overrides its global `a` styles, the rating star mask and the tab underline. When you add an SDK component, check its `data-slot` rules in `node_modules/@ui-sdk/core/dist/web.css`, then override them in the `@layer components` block in `app.css`. The component docs ship in `node_modules/@ui-sdk/react/docs/components/*.md`.

## How to add a feature (recipe)

Example: comments on posts.

1. **Schema**: add `migrations/0003_comments.sql` (`CREATE TABLE comment (...)`, indexes, a `comment_count` trigger on `post` if lists show it). Run `bun run db:migrate`, then `bun run schema:docs`.
2. **Types**: add the response shapes to `src/shared/types.ts`.
3. **API**: create `src/server/routes/comments.ts` with a `new Hono<AppEnv>()`, use `requireUser`, `HttpError` and bound SQL. Mount it in `src/server/app.ts`.
4. **Tests**: add `test/comments.test.ts`. Use `seedDemo()`, `signUp()` and `call()` from `test/helpers.ts`. Cover the 401 when signed out, 403 for someone else's comment, 422 validation and the happy path. Then `bun run test`.
5. **UI**: add the section to the post page with `useQuery`, a `MeasuredSkeleton` over the real rows with samples, an empty state, and an optimistic `patchCache` write. A new page gets a route module in `src/client/routes/` (copy `routes/post.tsx`: `pageLoader(key)`, `clientPage(key)`, `meta`, `headers`), a line in `routes.ts`, a `metaFor()` case in `src/server/seo.ts` (title, canonical, index rule, JSON-LD), and a link from `components/Layout.tsx` if primary.
6. **Canvas and queries**: add fixtures and a scenario (`src/client/canvas/`), and the endpoint to `scripts/lib/probe.ts` with a budget in `lint/query-budgets.json`.
7. **Verify**: run `bun run check` after each change and `bun run verify` before you hand it over, then check it in `bun run dev` at desktop width and at 390px in dark mode.

## Schema canvas

Dev only: `/schema` in `bun run dev` (never in the production bundle; the Worker 404s it). A pannable ERD of the **real local D1**: tables grouped by domain, FK edges with cardinality, triggers and FTS5 links as dashed edges, row counts and sizes. Click a table or column for indexes, triggers, 20 sample rows and the server queries touching it (`file:line`, `EXPLAIN QUERY PLAN`, scans flagged, rows read from the last `bun run check:queries`). The timeline steps through `migrations/`, highlighting what each added. Drag cards to arrange; positions save to `src/client/schema/layout.json` (commit it). Code: `src/client/schema/`, `scripts/vite-schema-plugin.ts`, `scripts/lib/schema.ts`.

Schema change: write the migration, `bun run db:migrate`, check `/schema`, then `bun run schema:docs` (regenerates `docs/schema.md`; `bun run check:slow` fails while it is stale) and commit. `bun run shots:schema` refreshes `docs/design/schema/`.
