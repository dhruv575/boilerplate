---
name: web-responsiveness
description: Perceived performance and responsiveness rules for the web client. Use when adding or changing a page, a loading state, data fetching, links, images, mutations (rate/shelf/follow), route code, or mobile layout; and when a screen "pops", jumps, shows a blank or spinner-only state, feels slow on Back, or the build warns about chunk size.
---

# Web responsiveness

Feedback on input within 100 ms, useful content fast, a page that settles without jumping. Inspect the whole loading sequence, not the final screenshot.

## Rules

- **Skeletons are real presentations.** `MeasuredSkeleton` (`ui/skeleton.tsx`) around the real component with inert samples (`components/samples.ts`); `SkeletonBlock` only for fixed lanes. Static fill, no shimmer, zero-duration reveal, same geometry as the loaded page, known labels stay real text, one `announce` per region.
  - Do: `<MeasuredSkeleton label="Loading article"><ArticleHead a={SAMPLE_DETAIL} /></MeasuredSkeleton>`. Don't: `<div className="h-4 animate-pulse bg-gray-200" />`, `if (loading) return <p>Loading…</p>`.
- **Data.** All reads via `useQuery(path)`; no fetching in effects. Back renders from cache (`staleTime`, `ScrollRestoration`); skeleton only when `data` is undefined. `PrefetchLink` warms one key + chunk on intent (Save-Data aware). Each route's `clientLoader` (`clientPage()` in `lib/page.ts`) prefetches and returns at once; only the first, server-rendered request waits for data. Navigation uses `<Link>`.
- **Mutations are optimistic.** `patchCache` returns an exact rollback; on failure roll back, toast once, invalidate. Counts move with the item. Busy buttons keep label and width, set `aria-busy`, and show a spinner only after ~150 ms.
  - Do: `const rollback = patchArticle(id, patch); try { await api(...) } catch { rollback(); notify(...) }`. Don't: `await api(...); refetch()`.
- **Toast only what the user can't see** (errors, undo, "Link copied").
- **Tabs and filters never refetch known data**: load the small set once and filter locally, or key per tab and prefetch neighbours; counts live in their own query; scroll is kept per tab. Off-screen lists get `invalidate(prefix, { refetch: false })`.
- **Layout stability.** Every `Cover` reserves size; the LCP image is `priority`, others lazy. Self-hosted Geist with swap, three weights. Late controls get fixed lanes. Nothing changes height by scroll position (`e2e/layout-shift.spec.ts`). Metadata rows: `min-w-0 truncate` on flexible parts, `shrink-0` on dates.
- **JavaScript cost.** Each page is a route module (`src/client/routes.ts`), split and preloaded by React Router; sheets, toasts and `motion` deferred; `React.lazy` at module scope; main chunk under Vite's 500 kB warning.
- **Mobile.** 44px targets, safe-area insets, `md` breakpoint checked at 390px, reduced-motion end states. Lighthouse mobile CLS < 0.1, TBT < 200 ms.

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

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `src/client/ui/skeleton.tsx`, `src/client/lib/api.ts`.
