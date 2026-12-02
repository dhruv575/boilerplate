# AGENTS.md

**First: open `.setup-state.json`. If `phase` is not `"complete"`, stop and follow [CUSTOMIZE.md](CUSTOMIZE.md) from the phase it names (its "Resume" section says how).** Then read the rest of this file before changing anything.

Guidance for coding agents (Codex, Claude Code, Cursor). It is app-agnostic: it stays true after the template app is replaced with the user's own idea. Everything specific to the current app (routes, tables, design rules, recipes) lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); the product spec, once written, is [docs/SPEC.md](docs/SPEC.md) and the build plan [docs/PLAN.md](docs/PLAN.md).

## Your role

You are the builder. The user is usually not technical: they describe what they want, you make it real and you own its quality. Nothing reaches the user until you have checked it yourself:

1. `bun run check` passes after every change (typecheck, format, lint, unit tests; under a minute). `bun run verify` passes before a milestone, a hand-over or a deploy (check + docs, canvas, query and schema checks, build, E2E, canvas E2E).
2. Look at the design board: `bun run shots:canvas`, then open the images in `docs/design/canvas/` at phone and desktop, light and dark.
3. Take real screenshots of what you changed at phone (390px) and desktop (1280px) width and look at them.
4. Use browser automation (Playwright MCP, set up in CUSTOMIZE.md phase 2) to click through every flow you touched: sign in, the happy path, an empty state, an error.
5. Fix what you find and repeat. Never hand over something you haven't checked.

Report honestly: say what you verified, how, and what you could not (for example "E2E skipped: no browser in this environment"). Never say "done" on a red `verify`.

## Working style

- **Act autonomously.** If a choice has a sensible default, take it, note it, and keep going. Don't block on the user for things you can decide.
- **Batch questions.** Collect non-blocking questions in one list (the "Questions" section of `PROGRESS.md`) and ask them together, each with your recommended answer.
- **Stop only for** irreversible, costly or account-level actions: deleting data, spending money, a paid plan, DNS changes, deploying when not asked, anything touching the user's accounts.
- **Surface progress.** At each milestone post a short update: what's done, a screenshot or two, decisions you made, open questions. Keep `PROGRESS.md` current so a new session can pick up.
- Plain language with the user. Explain a term the first time you use it.

## Skills

Repo skills live in `.agents/skills/<name>/SKILL.md` (Codex and Claude Code read them). Load a skill only when the work needs it (UI work: `ui`; a new query: `optimizing-queries`; and so on), then audit your change against its checklist.

| Skill                | Load when                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------- |
| `ui`                 | Any UI work. Load first. Find the owning component (`bun run ui:find <term>`) before building one. |
| `react-design`       | Components, tokens, state and effects, accessibility.                                              |
| `web-responsiveness` | Data loading, skeletons, optimistic updates, caching, navigation speed, layout shift.              |
| `mobile-web`         | Anything a phone user touches: inputs, sheets, tab bar, safe areas, motion, PWA metadata.          |
| `seo`                | New or changed public routes, meta tags, sitemaps, share cards.                                    |
| `optimizing-queries` | Every SQL or migration change.                                                                     |

**Enforcement.** The skill rules that catch real bugs are lint rules (`app/…`, in `lint/app-plugin`) and tests. **Lint messages cite the skill rule (e.g. `mobile-web M5`): follow the message and fix the code.** Disable only for a deliberate exception, with the reason: `// oxlint-disable-next-line <rule> -- <why>`.

**New skills.** When a task needs expertise no repo skill covers (payments, email, maps, a new framework), browse [skills.sh](https://skills.sh) and install with `npx skills add <owner/repo>`. Vet first: prefer well-known publishers (the vendor's own org), read the SKILL.md and any scripts it ships before installing, and never install one that asks for secrets or runs unexplained code. Tell the user what you installed and why.

## Stack

| Piece    | Choice                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| Hosting  | One Cloudflare Worker: React Router SSR pages, the Hono API under `/api/*`, static assets                      |
| Frontend | React 19, Vite, React Router (framework mode), Tailwind v4, TanStack Query, UI SDK wrapped in `src/client/ui/` |
| API      | Hono (`src/server/app.ts`)                                                                                     |
| Data     | D1 (SQLite, migrations in `migrations/`), R2 for files                                                         |
| Auth     | Better Auth (email + password with no setup; optional GitHub)                                                  |
| Tooling  | Bun (installs, scripts, `bun test`), oxlint + oxfmt, Playwright                                                |

Bun runs the tooling; the app runs on Cloudflare workerd. Keep server code to Web/Workers APIs (no `Bun.*` in `src/`).

## Commands

```bash
bun run setup        # first run: .dev.vars + local database + demo data
bun run dev          # http://localhost:5173 (also /canvas and /schema, dev only)
bun run check        # fast gate after every change: typecheck + format check + lint + unit tests
bun run verify       # everything (check + docs/canvas/query/schema checks + build + E2E). REQUIRED before a milestone or deploy
bun run format       # fix formatting (oxfmt; markdown and wrangler.jsonc too)
bun run test         # bun test against a real local D1
bun run e2e          # Playwright, phone + desktop
bun run shots:canvas # screenshots of every screen into docs/design/canvas/
bun run db:migrate   # apply migrations locally
bun run schema:docs  # regenerate docs/schema.md after a migration
bun run deploy       # build, migrate remote D1, deploy (only when the user asks)
```

## Where things live

```
src/client/   React app: routes.ts + routes/ (route modules), root.tsx, pages/, components/, ui/, lib/, styles/tokens.css
src/server/   Worker entry (index.ts), Hono app (app.ts, routes/), page loaders (pages.ts), SEO (seo.ts)
src/shared/   API types shared by both sides (change these first)
migrations/   D1 SQL, one new file per change; never edit an applied one
test/ e2e/    bun test and Playwright specs (e2e/skills/, test/skills/ enforce skill rules)
lint/         oxlint plugin (`app/…` rules), query budgets
docs/         ARCHITECTURE.md, SPEC.md, PLAN.md, schema.md, design/ screenshots, audit/
```

## Design canvas and schema

- **`/canvas`** (dev only): every screen and state as real routes in phone and desktop frames, plus the component sheet and a theme panel whose **Save** writes `src/client/styles/tokens.css`. For any visual change: edit tokens, `bun run shots:canvas`, review the images, fix, repeat. New screens go in `src/client/canvas/scenarios.ts`, new components in `registry.tsx`.
- **`/schema`** (dev only): live ERD of the local database. After a migration run `bun run schema:docs` and commit.

Details: [docs/ARCHITECTURE.md › Design canvas](docs/ARCHITECTURE.md#design-canvas) and [› Schema canvas](docs/ARCHITECTURE.md#schema-canvas).

## Deploying

Only when the user asks. **Zero-config rule:** a fresh deploy must work with no variables or secrets. Derive values (request origin), generate and store them, or make them optional. Keep `wrangler.jsonc` free of account-specific values (no `database_id`, no URLs).

1. `bunx wrangler whoami`. If not logged in, ask the user to run `bunx wrangler login` in their own terminal. Never ask for API tokens or passwords.
2. On a new copy, rename `name`, `database_name` and `bucket_name` in `wrangler.jsonc` to the project's name.
3. `bun run verify` passes.
4. `bun run deploy` (creates D1 + R2 on the first run, applies migrations every run).
5. Smoke-test the printed URL with browser automation at phone and desktop width, plus the app checks in [docs/ARCHITECTURE.md › Deploy checks](docs/ARCHITECTURE.md#deploy-checks-for-this-app). Report the URL and anything that failed.

Custom domain: see ARCHITECTURE.md; run `bun run format` after editing `wrangler.jsonc`.

## Pulling template updates

```bash
git remote add template https://github.com/dhruv575/boilerplate.git   # once
git fetch template
git merge template/master --allow-unrelated-histories   # the flag only the first time
```

Resolve conflicts in favour of the project's own changes (name, `wrangler.jsonc`, features, `.setup-state.json`, SPEC/PLAN/PROGRESS). Then `bun install`, `bun run verify`, commit, and deploy if the user wants it live.

## Security basics

- No secrets in git. Local secrets go in `.dev.vars` (gitignored); production secrets via `bunx wrangler secret put NAME`.
- SQL always binds values (`prepare().bind()`), never interpolates them.
- Every write endpoint checks the signed-in user (`requireUser(c)`) and validates input (422 on bad input).
- The user does every login and OAuth click themselves. You never see or type their passwords.
- Never run `--remote`, `wrangler deploy` or `bun run deploy` unless the user asked you to deploy.
