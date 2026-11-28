# Responsiveness and React audit

Date: 2026-11-27. Audited the whole client (`src/client/**`) against the checklists in
`.agents/skills/web-responsiveness/SKILL.md` (R1–R20) and `.agents/skills/react-design/SKILL.md` (D1–D16).
Status: **pass** (already compliant), **fixed** (changed in this pass), **n/a**.

## Numbers

### JS bundle (vite build, client)

|                                      | Before                 | After                                   |
| ------------------------------------ | ---------------------- | --------------------------------------- |
| Main entry `index-*.js`              | 767.4 kB (251.1 kB gz) | 452.9 kB (147.3 kB gz), **−41% gz**     |
| All client JS                        | 769.2 kB (252.1 kB gz) | 870.3 kB (298.0 kB gz) across 21 chunks |
| >500 kB chunk warning                | yes                    | **gone**                                |
| Article route chunk (incl. `motion`) | n/a (in main)          | 182.3 kB (61.0 kB gz)                   |
| Discover route chunk                 | n/a                    | 5.3 kB (2.0 kB gz)                      |

Total JS grows by about 46 kB gz because TanStack Query (~12 kB gz) and skullet (~6 kB gz) were added, and shared code is duplicated across chunk boundaries. First load on Discover now fetches about 165 kB gz instead of 252 kB.

### Lighthouse 13.6.0, mobile, simulated throttling, median of 3, `vite preview` with local seeded data

| Page               | Metric      | Before   | After       |
| ------------------ | ----------- | -------- | ----------- |
| Discover `/`       | Score       | 0.67     | 0.76        |
|                    | FCP         | 1443 ms  | 1587 ms     |
|                    | LCP         | 7003 ms  | **4192 ms** |
|                    | TBT         | 30 ms    | 65 ms       |
|                    | CLS         | 0.016    | **0**       |
|                    | Page weight | 6.9 MB   | **1.0 MB**  |
| Article `/a/13493` | Score       | 0.74     | 0.75        |
|                    | FCP         | 1385 ms  | 1382 ms     |
|                    | LCP         | 11435 ms | **7948 ms** |
|                    | TBT         | 4 ms     | 44 ms       |
|                    | CLS         | 0        | 0           |
|                    | Page weight | 1.9 MB   | 1.2 MB      |

Caveats:

- `vite preview` serves JS **uncompressed**: 453 KB transferred for a 147 KB gz file. Lighthouse's simulation charges the raw bytes, which inflates LCP on both runs. Cloudflare serves these files with compression, so treat the deltas, not the absolutes, as the signal. Unthrottled observed LCP is about 330–440 ms on both pages.
- TBT moved within Lighthouse's run-to-run noise (all values are under the 200 ms budget).
- The biggest LCP win is the cover proxy. It used to pass Substack originals through, about 900 KB for one hero. It now requests display-sized WebP from Substack's public image CDN (`w_160`/`320`/`960`): 4 KB, 15 KB and 129 KB.

### Images pass (2026-11-27, later)

Covers now use `srcset`/`sizes` over 160/320/640/960/1456 widths. Cloudflare Images was evaluated and left off (Free plan quota of 5,000 unique transformations a month); see AGENTS.md "Images".

Median page weight, Lighthouse mobile:

| Page     | Images  | Total    |
| -------- | ------- | -------- |
| Discover | 211 KiB | 1040 KiB |
| Article  | 143 KiB | 1199 KiB |

Before resizing, the totals were 6.9 MB (Discover) and 1.9 MB (Article). Fixed-width sizing (previous pass) and `srcset` give the same result on Lighthouse's mobile profile (412 px at DPR 1.75), so the browser still picks 960 for the hero. `srcset` pays off at other DPRs and on desktop, where it can pick 640 or 1456 instead of a single fixed width. Lighthouse SEO is 1.00 on all public page types (see `docs/audit/seo.md`).

## web-responsiveness checklist

| #   | Item                                                                 | Status    | Where                                                                                                                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Measured skeletons over real components, no hand-rolled placeholders | **fixed** | `ui/skeleton.tsx` (MeasuredSkeleton/SkeletonBlock, skullet 0.0.3, mirrors Cosign); `components/samples.ts`; `components/articles.tsx` (ArticleRowSkeleton, ArticleTileSkeleton, PubRowSkeleton); `pages/Article.tsx` ArticleSkeleton renders `ArticleHead`; `pages/Publication.tsx` `PubHeader`; `pages/Discover.tsx` greeting and chips; `pages/Shelves.tsx` profile header. The `.skeleton` pulse CSS was removed. |
| R2  | Static theme, zero reveal, one provider                              | **fixed** | `SkeletonTheme` in `components/Layout.tsx`; theme `animation:none`, surface/surface, reveal `{0,0}`                                                                                                                                                                                                                                                                                                                  |
| R3  | Skeleton geometry matches desktop and mobile                         | **fixed** | Same components and classes; see `docs/design/skeleton-*-loading.png` vs `-loaded.png`                                                                                                                                                                                                                                                                                                                               |
| R4  | One status per region; inert samples                                 | **fixed** | `announce={false}` on secondary regions; samples wrapped in `inert`                                                                                                                                                                                                                                                                                                                                                  |
| R5  | No useEffect fetching                                                | **fixed** | `lib/api.ts` now TanStack Query (the custom SWR-like cache was replaced)                                                                                                                                                                                                                                                                                                                                             |
| R6  | Instant Back; scroll restored                                        | **fixed** | `staleTime` 30 s / `gcTime` 10 min; `<ScrollRestoration/>` in Layout                                                                                                                                                                                                                                                                                                                                                 |
| R7  | Cached content kept during refetch                                   | pass      | Skeleton only when `isPending` (no data)                                                                                                                                                                                                                                                                                                                                                                             |
| R8  | Intent prefetch, bounded                                             | **fixed** | `PrefetchLink` in `components/articles.tsx` (hover/focus/touchstart → one data key plus the route chunk; skipped with Save-Data). Route loaders in `main.tsx` start data in parallel with the chunk. The article hero image is preloaded from the route.                                                                                                                                                             |
| R9  | Optimistic with exact rollback                                       | **fixed** | `patchCache` returns a snapshot rollback; `components/shelf.ts` uses it instead of refetch-all; Article `YourRating` keeps its local commit/rollback                                                                                                                                                                                                                                                                 |
| R10 | Pending keeps label                                                  | pass      | `ShelfAction` (spinner replaces icon, label stays, `aria-busy`); `SaveStatus`                                                                                                                                                                                                                                                                                                                                        |
| R11 | Media reserved; lazy except LCP                                      | **fixed** | `ui/Cover.tsx` `priority` (eager, `fetchPriority=high`) on the article hero; `width` → `?w=` sizes; `server/routes/images.ts` resizes                                                                                                                                                                                                                                                                                |
| R12 | Fonts self-hosted with swap                                          | pass      | `styles/tokens.css` (Geist from the `geist` package, three weights)                                                                                                                                                                                                                                                                                                                                                  |
| R13 | Byline stays one line on mobile                                      | **fixed** | `ArticleHead` in `pages/Article.tsx`: name truncates, author hidden below md, date `shrink-0` (see `skeleton-article-mobile-loaded.png`)                                                                                                                                                                                                                                                                             |
| R14 | Route splitting; module-scope lazy                                   | **fixed** | `main.tsx` react-router `lazy`; `Layout.tsx` sheet `lazy()` at module scope                                                                                                                                                                                                                                                                                                                                          |
| R15 | Defer closed or non-critical UI                                      | **fixed** | Sheets and Better Auth client load on first open (warmed on hover); toasts at idle (`ui/Toaster.tsx` → `toast-region.tsx`); `motion` only in the Article chunk (`ui/rating.tsx`, `ui/motion.tsx`); PillTabs split to `ui/tabs.tsx`                                                                                                                                                                                   |
| R16 | No chunk warning                                                     | **fixed** | See the bundle table                                                                                                                                                                                                                                                                                                                                                                                                 |
| R17 | 44 px touch targets                                                  | **fixed** | `buttonClass` md now `max-md:h-11` (sm already `min-h-[44px]`); chips `max-md:h-11`; tab bar `min-h-[44px]`                                                                                                                                                                                                                                                                                                          |
| R18 | Safe areas                                                           | pass      | Page tops use `max(…, env(safe-area-inset-top))`; tab bar uses the bottom inset                                                                                                                                                                                                                                                                                                                                      |
| R19 | Reduced motion                                                       | pass      | `app.css` reduced-motion block; `useReducedMotion` in Ticker/RatingInput; Spinner `motion-reduce:animate-none`                                                                                                                                                                                                                                                                                                       |
| R20 | CLS < 0.1, TBT < 200 ms                                              | pass      | CLS 0 / 0; TBT 65 / 44 ms                                                                                                                                                                                                                                                                                                                                                                                            |

## react-design checklist

| #   | Item                                             | Status    | Where                                                                                                                                                                                                 |
| --- | ------------------------------------------------ | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `@ui-sdk/*` only in `src/client/ui`              | pass      | grep: no imports outside `ui/`                                                                                                                                                                        |
| D2  | No inline components; module-scope lazy          | pass      | Layout sheets and routes are lazy at module scope                                                                                                                                                     |
| D3  | Stable keys                                      | **fixed** | Reader notes keyed `handle-createdAt` instead of the index (`pages/Article.tsx`); rail skeletons use sample ids                                                                                       |
| D4  | Effects only for external systems                | **fixed** | Removed the props→state sync effect in `YourRating`; it is now keyed by `a.id`. The remaining effects are timers (SaveStatus), motion animation (Ticker, AnimatedStar) and idle scheduling (Toaster). |
| D5  | Server data in cache; colocated state; URL state | pass      | Search query and tab in the URL; sheet state in Layout                                                                                                                                                |
| D6  | Memo only where useful                           | pass      | Only the Layout context value and its callbacks are memoized                                                                                                                                          |
| D7  | No numeric `&&`                                  | pass      | Counts use `!= null` or `.length ?`                                                                                                                                                                   |
| D8  | Specific entries; heavy libraries out of chrome  | **fixed** | `motion` and the rating/segmented SDK moved out of `primitives.tsx` (`ui/rating.tsx`, `ui/text-input.tsx`, `ui/tabs.tsx`)                                                                             |
| D9  | Tokens only                                      | **fixed** | `ui/Sheet.tsx` drawer handle `#555860` → `bg-line-strong`. Generated cover palettes are the documented exception.                                                                                     |
| D10 | Geist, sentence case, no eyebrows                | pass      | No `uppercase` or tracking-widest in the client                                                                                                                                                       |
| D11 | No decorative shadows or gradients               | pass      | Only `--shadow-dialog` on dialogs and toasts                                                                                                                                                          |
| D12 | One easing; 150–250 ms; no `transition: all`     | pass      | `--ease`/`EASE`; check draw is 220 ms; no `transition-all`                                                                                                                                            |
| D13 | Focus visible                                    | pass      | `app.css` global `:focus-visible` ring                                                                                                                                                                |
| D14 | Labels                                           | pass      | Inputs labelled; icon buttons have `aria-label` (17 sites)                                                                                                                                            |
| D15 | AA contrast                                      | pass      | `--muted` #737373 on white is 4.7:1; dark #a4a4a0 on near-black is above 7:1                                                                                                                          |
| D16 | Semantics; not color-only                        | pass      | One h1 per page; `aria-pressed`/`aria-busy`; ratings have text                                                                                                                                        |

## Screens

`docs/design/skeleton-discover-desktop-{loading,loaded}.png`, `skeleton-article-desktop-{loading,loaded}.png`,
`skeleton-article-mobile-{loading,loaded}.png` (API reads held in Playwright to capture the loading state), plus the refreshed
`build-discover-desktop.png`, `build-article-desktop.png`, `build-mobile-dark.png`.

## Not done / limits

- The Lighthouse runs are local `vite preview` (no compression), not a deployed Worker.
- An article with no cover still triggers the hero preload, which returns a cheap 404.
- Avatar (UI SDK, about 20 kB gz of core) is still in the main chunk because the header uses it.

## Round 5: account, profile, onboarding, two-stage rating (2026-11-27)

These new screens were re-checked against both checklists.

| Item                             | Status           | Where                                                                                                                                                                                                                                              |
| -------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1/R3 measured skeletons         | pass             | `/account` and `/u/:handle` use `MeasuredSkeleton` over the real `ProfileHeader` with samples (`pages/Account.tsx` `SAMPLE_ME`, `pages/Shelves.tsx` `SAMPLE_PROFILE`). Onboarding lists use fixed-height surface placeholders matching row height. |
| R5/R7 query cache                | pass             | `/me/profile`, `/handles/:h` (debounced 300ms), `/onboarding/*` all via `useQuery`; profile edits and avatar uploads `invalidate("/")`                                                                                                             |
| R9/R10 optimistic + labels kept  | pass / **fixed** | Star tap saves optimistically and rolls back with a toast. Save/Use photo/Follow N keep labels with a spinner. The optimistic patch now also sets `myStatus: "read"` (`components/shelf.ts`), matching the server.                                 |
| R11 media                        | pass             | Avatars are 512px WebP from R2 with immutable cache; covers in the flow use `sizes`                                                                                                                                                                |
| R14/R15 splitting                | pass             | `/account`, `/account/edit`, `/welcome` are lazy routes. The rating flow uses CSS animations (`.star-pop`, `.rise-in`), so it needs no motion runtime.                                                                                             |
| R17 touch targets                | pass             | Stars ≥44px, onboarding buttons 52px, settings rows 52px, theme radios 44px on mobile                                                                                                                                                              |
| R18 safe areas                   | pass             | Onboarding footer uses `env(safe-area-inset-bottom)`, and the tab bar is hidden during onboarding                                                                                                                                                  |
| R19 reduced motion               | pass             | Global reduced-motion rule covers `.star-pop`, `.rise-in` and progress transitions                                                                                                                                                                 |
| D4 effects                       | pass             | Effects only for the crop canvas, image load, debounce timer and flow timers. The sign-in sheet's mode-from-reason uses render-time state adjustment, not an effect.                                                                               |
| D9–D12 visual rules              | pass             | Tokens only, sentence case, no eyebrows or gradients, one easing family, 150–260ms                                                                                                                                                                 |
| D13–D16 a11y                     | pass             | Star picker is a radiogroup with arrow keys; progress bars have `role=progressbar`; handle errors use `aria-invalid` + `aria-describedby` + polite live hint; note counter is live near the limit                                                  |
| Bug: pre-filled star / "Shelved" | **fixed**        | See `docs/design/rating-interaction.md` "Two-stage rating"                                                                                                                                                                                         |

Screens are in `docs/design/r5/` (mobile dark + desktop light), with recordings `rating-flow-*.mp4` and `onboarding-mobile-dark.mp4`.

## Round 6 (2026-11-27): iPhone Safari feedback

Checked at 390x664 (Safari's toolbar takes about 180px of an 844px screen), mobile dark, and at 1280x860 desktop light. Screenshots are in `docs/design/r6/`. The script is `pw/round6.mjs`; every assertion passes except the one below.

| Screen            | Finding                                                                         | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crop sheet        | Cancel and "Use photo" were pushed below the fold                               | `Sheet` has a max height of `100dvh` minus the top safe area, the body scrolls internally, and the new `footer` slot is pinned above `safe-area-inset-bottom`. Measured: "Use photo" ends at 626px of 664.                                                                                                                                                                                                                                                                       |
| Crop sheet        | Three sliders, with the fill drawn on the wrong side                            | Drag pans and pinch or wheel zooms on the image. Pointer events are captured and `touch-action: none` is set. One zoom slider remains, styled by `.range` with a neutral track and no partial fill. The crop math is in `lib/crop.ts` and tested in `test/crop.test.ts`.                                                                                                                                                                                                         |
| Handle input      | The "@" was drawn over the first letter (TextInput's `max-md:px-4` beat `pl-7`) | `PrefixInput`: the border is on the wrapper and the prefix is a flex item, so the two can't overlap. The text is 16px on phones (no iOS zoom). Measured: prefix right edge 52px, text starts at 62px.                                                                                                                                                                                                                                                                            |
| Discover → search | The keyboard didn't open on iOS                                                 | The tap handler focuses an always-mounted proxy input synchronously, then navigates. The /search input takes focus on mount. The tab-bar Search does the same. On desktop, the persistent header box opens /search on focus. The test checks `document.activeElement` on /search for all three paths.                                                                                                                                                                            |
| Search            | Results only appeared on submit                                                 | Results are live. The URL updates 180ms after typing stops, with `replace` (history length stays at 3). `keepPreviousData` keeps results visible, dimmed, while the next query loads. The query `AbortSignal` cancels stale requests. Results need at least 2 characters. Matches are wrapped in `<mark>`. The empty state shows recent searches, categories and popular publications.                                                                                           |
| Article           | The rating sat below the hero, actions and excerpt                              | The mobile header is compact (76px thumbnail beside the title), with the rating block right after it: 44px stars plus the average and count. Its top is at 178px of 664. Tapping a star saves and opens the note sheet. Read on Substack and Want are secondary. A sticky Rate / Read on Substack bar sits above the tab bar once the block scrolls away. On desktop the rating, average, distribution and shelf share one sticky panel beside the title, and the banner is 3:1. |
| Global            | `h-11` measures 41px because the root font is 15px on phones                    | New tap targets use an explicit `h-[44px]`.                                                                                                                                                                                                                                                                                                                                                                                                                                      |

Known test limit: Playwright's mobile emulation (`isMobile`) ignores wheel events, so wheel zoom is asserted on desktop only. Pinch uses the same handler (two pointers) and needs a real device to check.

## Round 7 (2026-11-27): editorial Discover

- **Data:** `/api/discover` adds `frontPage()`: lead, trending (`trendingRated`), topic shelves (follows → onboarding topics → largest), "because you liked", recent notes, activity counts and category tiles. Everything is real. With no recent ratings, the section is honestly titled "Fresh from popular publications". Tested in `test/api.test.ts`.
- **Layout:** stories are de-duplicated client-side in reading order. Sections with fewer than 3 items are hidden.
- **Loading:** the lead and trending skeleton is `MeasuredSkeleton` over the real components. Shelves reuse `ArticleTileSkeleton`. Links prefetch on intent (`ArticleLink`).
- **Cosign rules:** no gradients (the tile scrim is solid `black/45`), no eyebrows, sentence case. Hierarchy comes from Geist size and weight: hero 56/38, lead headline 34/27, rank numerals.
- **Iterations:** iteration 1 had a duplicated lead story, two star rows under the lead, a 1-item "More worth reading" and grey tiles. Iteration 2 fixed all four (`*-v2.png`).
