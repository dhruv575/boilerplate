---
name: web-responsiveness
description: Perceived performance and responsiveness rules for the Stxcks web client. Use when adding or changing a page, a loading state, data fetching, links, images, mutations (rate/shelf/follow), route code, or mobile layout; and when a screen "pops", jumps, shows a blank or spinner-only state, feels slow on Back, or the build warns about chunk size.
---

# Web responsiveness

Optimize three moments separately: feedback on input (<100 ms), useful content, and a
visually settled page. Inspect the full loading sequence, not just the final screenshot.

## Rules

### Loading states

- **Skeletons are measured real presentations.** Use `MeasuredSkeleton` (src/client/ui/skeleton.tsx) around the real component rendered with inert samples (components/samples.ts). Use `SkeletonBlock` only for fixed image/control lanes. Never import `skullet` elsewhere; never hand-roll grey boxes.
- **Static fill, no shimmer, zero reveal.** The theme is `var(--surface)` for base and highlight, `animation: none`, reveal `{duration:0, hold:0}`. Don't add pulses, fades or minimum durations.
- **One destination-shaped layout.** The skeleton has the same columns, gutters, media ratios and control lanes as the loaded page (including mobile breakpoints). No generic spinner first and then a different skeleton.
- **Known labels stay real text.** Section headings, tabs and nav render immediately; only unknown content is a placeholder.
- **One status per region.** `announce` on one skeleton per region; pass `announce={false}` to the others. Samples are `inert`.
- Do: `<MeasuredSkeleton label="Loading article"><ArticleHead a={SAMPLE_DETAIL} /></MeasuredSkeleton>`
- Don't: `<div className="h-4 w-64 animate-pulse bg-gray-200" />`, `if (loading) return <p>Loading…</p>`

### Data, cache, navigation

- **All reads go through TanStack Query** via `useQuery(path)` in src/client/lib/api.ts. No `useEffect(() => fetch(...))`.
- **Back is instant.** `staleTime` 30 s and `gcTime` 10 min mean a revisited page renders from cache and revalidates in place. `ScrollRestoration` restores scroll.
- **Keep content while refreshing.** Only show a skeleton when `data` is undefined, never over cached data.
- **Prefetch on intent, bounded.** Article and publication links use `PrefetchLink` (hover, focus, touchstart). It warms one data key plus the route chunk, and skips when Save-Data is on. Don't prefetch whole lists on viewport.
- **Client loaders warm data, never block.** Each route's `clientLoader` (`clientPage()` in lib/page.ts) calls `prefetch()` and returns at once; only the first, server-rendered request waits for data.
- **Real links for navigation.** Use `<Link>`, not `onClick={() => navigate()}`, so modified clicks and new tabs work.

### Mutations

- **Optimistic with exact rollback.** `patchCache` returns a rollback that restores the snapshot. Call it on failure, toast once, then invalidate the affected prefixes.
- **Pending keeps the label.** A busy button keeps its text and width, swaps the icon for `Spinner`, and sets `aria-busy`. Don't replace the label with "Saving…" or disable the layout.
- Do: `const rollback = patchArticle(id, {myStatus}); try { await api(...) } catch { rollback(); notify(...) }`
- Don't: `await api(...); refetch()` with nothing changing until the server answers.
- **Toast only what the user can't see.** Errors (with the undo already applied), undo offers, and invisible effects ("Link copied"). A visible result (the star fills, the button says "Saved", the page navigates) is its own confirmation: no "Signed in", "Rated", "Publication added" toasts. Toasts sit centered in the content shell (≤360px, gutters + safe area), above the tab bar, and auto-dismiss in ~3s.

### Actions feel instant

The reader acts; the screen answers in the same frame. Never make them watch data they already have reload.

- **Same-frame feedback.** Every action (rate, shelve, follow, toggle, tab, filter) updates the UI before the request resolves: optimistic cache patch with exact rollback (`setShelf`, `saveRating`), including any counts derived from it (shelf tab counts move with the item).
- **Tabs and filters never refetch known data.** Load the whole small set once and filter locally (Shelves loads every shelf + counts in one `/me/shelves`; profile Read/Want come from one `/users/:handle`). When a set is too big for that, key each tab separately, prefetch adjacent tabs on mount/hover, and keep the counts in their own query that does not depend on the tab.
- **Cached first, revalidate silently.** `staleTime` + `keepPreviousData`/`placeholderData`: show what's cached immediately; a background refetch replaces it without a skeleton, spinner or count change unless the data actually changed.
- **Don't reshuffle the page under the finger.** After a mutation, refetch only what must change now. Lists elsewhere get `invalidate(prefix, { refetch: false })` and refresh on their next visit (Follow does this).
- **No layout jumps or count flicker.** Counts render from one source; never show "0" or blank while a count reloads. Reserve space for numbers (tabular figures).
- **Per-tab scroll.** Switching back to a tab returns to where the reader was (local filtering keeps the list mounted; separate lists keep their own scroll).
- **Pending indicators only after ~150 ms.** Fast actions show no spinner at all; slow ones get `aria-busy` and a delayed indicator, never a flash.

### Layout stability (CLS)

- **Reserve media boxes.** Every `Cover` has an explicit size or `aspect-[x/y]` class. Images fill an absolutely positioned box.
- **LCP image is eager.** The page hero uses `<Cover priority>` (eager, `fetchPriority="high"`). Everything else is `loading="lazy"` and `decoding="async"`.
- **Fonts don't reflow.** Geist is self-hosted (package `geist`) with `font-display: swap`, in three weights only. Don't add CDN webfonts or more weights; verify CLS after font changes.
- **Late controls get a lane.** Follow and shelf buttons, counts and avatars have fixed heights and widths so their arrival doesn't rewrap text.
- **No height changes at the end of the page.** Nothing mounts, unmounts or resizes in flow based on scroll position or viewport/toolbar size (see mobile-web "Static document height"); `e2e/layout-shift.spec.ts` guards Discover and the article page.
- **One-line metadata.** Byline and meta rows use `min-w-0` + `truncate` on flexible parts and `shrink-0` on dates, so the date never drops to its own line on a phone.

### JavaScript cost

- **Split by route.** Each page is a route module (`src/client/routes.ts`); React Router splits and preloads them. Layout (chrome) is the shared layout route.
- **Defer what's closed or below the fold.** Sheets (Dialog/Drawer and Better Auth) load on first open, warmed on hover. Toasts load at idle. `motion` lives only in the Article chunk.
- **Lazy types at module scope.** Never call `React.lazy` inside a component.
- **Watch the build.** The main chunk must stay below Vite's 500 kB warning. Record gzip sizes when a change adds a dependency.

### Mobile and input

- **44 px targets on touch** (`max-md:h-11`, `min-h-[44px]`). Desktop may use 32–36 px.
- **Safe areas.** Top padding uses `max(Npx, env(safe-area-inset-top))`, and the tab bar adds `env(safe-area-inset-bottom)`.
- **Breakpoint is `md` (768 px).** Check 390 px wide with long real titles. No horizontal document scroll.
- **Reduced motion.** Every animation has a `motion-reduce:`/`prefers-reduced-motion` path that shows the end state.
- **Latency budget.** Input feedback within 100 ms, a skeleton or cached page within 100 ms of navigation, and no long task over 50 ms on interaction. Lighthouse mobile CLS < 0.1 and TBT < 200 ms.

## Checklist

- [ ] R1 Every loading state uses MeasuredSkeleton/SkeletonBlock with real components and samples; no hand-rolled placeholder or text-only loading
- [ ] R2 Skeleton theme is static (no shimmer or pulse) with zero-duration reveal; one provider in Layout
- [ ] R3 Skeleton geometry matches the loaded layout at desktop and mobile
- [ ] R4 One `role=status` per loading region; samples are inert
- [ ] R5 No `useEffect` fetching; all reads use the query cache
- [ ] R6 Back/revisit renders from cache with no skeleton; scroll is restored
- [ ] R7 Cached content stays visible during refetch
- [ ] R8 Article and publication links prefetch data and chunk on hover, focus or touch (bounded, Save-Data aware)
- [ ] R9 Rating, shelf and follow are optimistic with exact rollback and a toast on failure
- [ ] R10 Pending buttons keep their label and width and set `aria-busy`
- [ ] R11 Media have reserved aspect ratios or sizes; non-LCP images are lazy; the LCP image is eager and high priority
- [ ] R12 Fonts are self-hosted with swap; no layout shift from font load
- [ ] R13 Metadata rows don't wrap awkwardly on 390 px (byline date stays inline)
- [ ] R14 Routes are code-split; lazy factories are at module scope
- [ ] R15 Closed and non-critical UI (sheets, toasts, motion) is deferred
- [ ] R16 No chunk-size warning; sizes are recorded
- [ ] R17 Touch targets are ≥ 44 px on mobile
- [ ] R18 Safe-area insets are respected at top and bottom
- [ ] R19 Reduced motion is honored everywhere
- [ ] R20 Lighthouse mobile CLS < 0.1 and TBT < 200 ms on Discover and Article
- [ ] R21 Every action changes the UI in the same frame (optimistic), counts included, with exact rollback
- [ ] R22 Switching tabs/filters fires no data request and never changes or blanks counts (e2e: `e2e/shelves.spec.ts`)
- [ ] R23 Cached data renders immediately; revalidation is silent (no skeleton, no flicker) unless data changed
- [ ] R24 Mutations don't refetch-and-reshuffle the page being acted on (`invalidate(…, { refetch: false })` for off-screen lists)
- [ ] R25 Adjacent tabs are loaded or prefetched; scroll is kept per tab
- [ ] R26 Pending indicators appear only after ~150 ms

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"web-responsiveness"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- C:\dev\a16z\cosign\design.md: loading, motion and skeleton visual rules
- C:\dev\a16z\cosign\packages\ui\src\MeasuredSkeleton.tsx, MeasuredSkeleton.module.css, SkeletonBlock.tsx: the Skullet owners mirrored here (skullet 0.0.3)
- C:\dev\a16z\cosign\.agents\skills\cosign-web-responsiveness\SKILL.md: shells, retained content, bounded prefetch, stable lazy identity, no minimum skeleton durations
- C:\dev\a16z\cosign\docs\WEB_RESPONSIVENESS_GUARDS.md: guard contracts and their limits
- C:\dev\hobbies\development_blogs\vercel\REACT-RULES.md: bundle-preload, bundle-dynamic-imports, bundle-conditional, client-passive-event-listeners, rendering-content-visibility, rerender-transitions, rerender-use-deferred-value
- C:\dev\hobbies\development_blogs\vercel\ASSESSMENT.md: bundle budgets, interaction attribution
- docs/audit/responsiveness-and-react.md: the latest audit against this checklist
