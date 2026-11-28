# Mobile web audit (skill: `.agents/skills/mobile-web`)

Date: 2026-11-27. Viewports: 390x664 (iPhone with Safari's toolbars) mobile dark, and 1280x860 desktop light. Script: `pw/round7.mjs` (scratchpad). Screenshots: `docs/design/r7/`.

## The reported bug: "starting to type makes me lose focus"

Root cause. There were two, and both are fixed:

1. **Lazy route between the tap and the input.** The Discover search tap focused the hidden proxy and then navigated to `/search`, but `/search` was a lazy chunk. On a phone the chunk takes 100–800ms to arrive. Keystrokes typed in that window went into the invisible proxy. When the page mounted, its autofocus moved focus to an empty input, so the text was gone and it looked like focus was lost.
   - Fix: `/search` is in the main bundle.
   - Fix: on mount, the real input takes over the proxy's value and caret. It only takes focus if focus is still on the proxy or `body`.
2. **A late URL echo overwrote newer typing.** The debounced `?q=clim` could land while the field already said `climate`. The URL-sync path then set the value back to `clim`, which reset the caret and could drop characters.
   - Fix: SearchBox remembers the queries it wrote to the URL and ignores their echoes.

The input never unmounts. `?q=` updates use `replace`, and there is no `key` and no Suspense boundary around it. The test types "boring infra" immediately after the tap. Debounced URL writes land mid-word. After every keystroke it checks that `document.activeElement` is the same tagged DOM node. Result: **PASS** on mobile and desktop, with no keystrokes lost and the URL synced. Frames are in `search-seq-*.png`.

## Checklist

| #   | Result           | Notes                                                                                                                                                                                                     |
| --- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | **fixed**        | Same DOM node across `?q=` updates; echo guard                                                                                                                                                            |
| M2  | **fixed**        | Synchronous proxy focus; `/search` eager; proxy handoff                                                                                                                                                   |
| M3  | **fixed**        | All inputs, the select and the textarea are 16px on phones. The add-publication URL field now has `type=url`, `inputMode=url`, `autoCapitalize=none` and `enterKeyHint=go`.                               |
| M4  | **fixed**        | Viewport now has `interactive-widget=resizes-content`. No submit lives only in a bottom bar.                                                                                                              |
| M5  | **pass**         | New targets use explicit 44px. The `h-11` = 41px trap is documented.                                                                                                                                      |
| M6  | **pass**         | `.press` `:active`; Tailwind v4 gates `hover:` to hover-capable devices                                                                                                                                   |
| M7  | **fixed**        | `touch-action: manipulation` on controls; `user-select: none` and no callout on buttons, tabs and nav                                                                                                     |
| M8  | **pass**         | Crop canvas has `touch-none`, pointer capture and two-pointer pinch                                                                                                                                       |
| M9  | **pass**         | UI SDK Drawer physics, dvh cap, internal scroll, pinned footer (round 6)                                                                                                                                  |
| M10 | **pass**         | Inner scrollers use `data-scroll-lock` (overscroll contain); no edge gestures                                                                                                                             |
| M11 | **pass**         | `dvh` and safe-area insets on the tab bar, sheets and sticky bar; no `100vh`                                                                                                                              |
| M12 | **fixed**        | `applyTheme()` re-points `theme-color` when the theme is forced. Added `manifest.webmanifest`, `apple-touch-icon.png` (180), 192/512 icons and apple web-app metas, all excluded from `run_worker_first`. |
| M13 | **pass**         | One ease-out curve, 150–250ms, transform and opacity only, reduced-motion respected                                                                                                                       |
| M14 | **fixed**        | Re-tapping the active tab scrolls to top (smooth unless reduced motion). Scroll is restored and data is cached.                                                                                           |
| M15 | **pass**         | The article Rate bar sits above the tab bar and home indicator                                                                                                                                            |
| M16 | **pass**         | No horizontal page scroll on the new home, signed in or out (checked)                                                                                                                                     |
| M17 | **pass**         | Home shelves snap, bleed to the edge and lazy-load images with `sizes`                                                                                                                                    |
| M18 | **needs device** | The iOS keyboard actually opening, the pinch feel, rubber-banding and the toolbar overlap can't be checked in emulation                                                                                   |

## vaul vs the UI SDK Drawer

**Decision: keep the UI SDK Drawer.** `@ui-sdk/core` `sheetPhysics.ios` already implements what vaul offers:

- Fling-velocity dismissal (`minFlingVelocity` 0.5, `velocityHorizon` 70ms).
- A UIKit-fitted rubber-band (`rubberBand` 1.9 / 24).
- Touch slop, momentum damping and projection.

vaul would add a second sheet model and about 10 KB without adding behaviour. The gaps were ours, not the drawer's: no height cap, no internal scroll and no pinned footer. Round 6 fixed them in `ui/Sheet.tsx`.

## Incident: stale chunk after deploy (2026-11-27)

An iPhone tab loaded before a deploy showed "Unexpected Application Error! 'text/html' is not a valid JavaScript MIME type … Discover-DnduLx4Y.js".

Causes:

1. `not_found_handling: "single-page-application"` returned the HTML shell with a 200 for a deleted chunk.
2. The route error went to react-router's default error element.

Fixes (M19):

- `/assets/*` misses now return 404.
- The shell is always revalidated.
- `recoverChunk` covers route `lazy` and the lazy sheets; `vite:preloadError` is handled too. Both do one reload per build id, then show `RouteError` ("Stxcks was updated · Reload").
- Tests: `test/version-skew.test.ts` (error detection). The Playwright check `pw/skew.mjs` checks the live 404, the one-time reload on a 404 chunk, and the update screen when the chunk stays missing.
