---

name: mobile-web
description: Make the Stxcks web client feel like a native iPhone/Android app in mobile Safari and Chrome. Use when adding or changing anything a phone user touches: inputs and search, sheets and drawers, tab bar and navigation, sticky bars, gestures, horizontal shelves, viewport/safe-area layout, motion, icons and PWA metadata; and whenever someone reports "loses focus", "keyboard closes", "zooms in", "jumps", "laggy tap", "stuck hover", or "doesn't feel native".
---

# Mobile web (native feel)

Sources: Emil Kowalski's design-engineering skills (`emil-design-eng`, `mobile-native`,
`animate`, `animation-performance`, `break-ui`), Cosign's iOS/web learnings and the UI SDK
sheet physics. Chrome device emulation is **not** a phone: it can't reproduce the keyboard,
sticky hover, rubber-banding, safe areas or tap delay. Say which checks need hardware.

## Rules

### 1. Focus and keyboard (the worst failures)

- **An input the user is typing in never unmounts.** No `key` that changes with the value or the URL, no Suspense/lazy boundary between the tap and the input, no conditional render that swaps it for a skeleton. `?q=` updates use `navigate(..., { replace: true })` and the same DOM node stays.
- **iOS only opens the keyboard for `focus()` inside the user gesture.** If the input lives on the next screen, focus an always-mounted proxy in the tap handler (`openSearch()` in Layout.tsx), then navigate. The destination route must be in the main bundle (`/search` is not lazy) so the real input mounts in the same frame, and it takes over the proxy's value and caret.
- **URL echoes never overwrite newer typing.** A debounced write of "clim" landing while the field says "climate" is ignored (SearchBox's `sent` list).
- **Inputs are ≥16px on phones** (otherwise iOS zooms). Never "fix" zoom with `maximum-scale`/`user-scalable=no`.
- Set `type`, `inputMode`, `enterKeyHint`, `autoComplete`/`autoCapitalize` on every field (`type="search" enterKeyHint="search"`, handles `autoCapitalize="none"`).
- Viewport meta has `interactive-widget=resizes-content` (Android resizes the layout for the keyboard). Fixed bottom UI sits on the layout viewport; on iOS it may hide behind the keyboard, so never put the submit action _only_ in a bottom bar while typing.
- Do: `<SearchBox autoFocus />` rendered once per screen. Don't: `<input key={q} />`, `if (loading) return <Skeleton/>` around a form, `setTimeout(() => input.focus(), 300)`.

### 2. Touch

- Targets ≥44×44 CSS px. Root font is 15px, so `h-11` is 41px: use `h-[44px]`/`min-h-[44px]`.
- Feedback on press: `.press` (`:active` scale 0.97, 160ms ease-out). Never rely on hover; Tailwind v4 `hover:` is already gated by `(hover: hover)`.
- `touch-action: manipulation` on controls (no double-tap-zoom wait); `-webkit-tap-highlight-color: transparent`; `user-select: none` + `-webkit-touch-callout: none` on buttons/tabs, never on text.
- Gesture surfaces declare `touch-action` (`none` on the crop canvas, `pan-y` for horizontal swipers). Passive listeners for scroll/touch unless you call `preventDefault`.

### 3. Gestures and sheets

- Sheets are the UI SDK Drawer (`ui/Sheet.tsx`): fling velocity dismissal (`minFlingVelocity` 0.5), UIKit-fitted rubber-band, touch slop, momentum damping. Don't add `vaul` on top: same model, second dependency.
- Short tasks use the **inset floating card** (`Sheet card`): inset from the edges, all corners rounded, riding above the keyboard via the SDK drawer viewport's `--keyboard-inset` / `--visual-viewport-height` (don't add your own visualViewport math on top). If a later stage needs the keyboard, mount its field hidden in the earlier stage and focus it inside the tap that advances (rate-flow's note field).
- Sheet height ≤ `100dvh` minus top inset; body scrolls internally (`overscroll-behavior: contain`); primary actions go in the pinned `footer` above `safe-area-inset-bottom`.
- Drags use pointer capture and ignore extra pointers (except deliberate pinch). Boundaries damp, never hard-stop.
- Never hijack the left-edge swipe-back; no horizontal gesture handlers on full-width page containers.
- Horizontal shelves: `overflow-x-auto snap-x snap-mandatory scroll-px-[gutter]`, bleed to the screen edge, `data-scroll-lock` (overscroll contain), hidden scrollbar.

- Sheets must visibly slide up (translateY 100% to 0, the SDK spring, backdrop fade) and slide down on dismiss or flick. A popup that is open on its first render skips its entrance in the SDK, so `Sheet` mounts closed and opens on the next frame. Check it with a frame-by-frame probe, not by eye.

### 4. Viewport

- `viewport-fit=cover`; pad with `env(safe-area-inset-*)`; `100dvh` for app-height, `svh` for heroes. Never `100vh`.
- **Static document height.** Nothing in normal flow may depend on the toolbar state: no `env(safe-area-inset-bottom)` in page padding (Chrome on iOS flips it between 0 and 34px as its bottom toolbar shows and hides at the end of the page), no `dvh` on content height (use `svh`), no content mounted/unmounted by IntersectionObserver or scroll position (sticky bars are `fixed` and toggle opacity/transform only), and every lazy element reserves its size. Bottom clearance for the tab bar is a constant. A height change at the bottom of the page reads as a ~200px jump on iOS. `e2e/layout-shift.spec.ts` scrolls Discover and an article to the end in Chromium and WebKit and fails on any layout shift > 0.01 or document-height change.
- End pages just below the last section: one bottom clearance (the layout's), not page padding on top of it.
- `theme-color` per scheme, and `applyTheme()` re-points it when the user forces light/dark.
- Installable: `manifest.webmanifest`, `apple-touch-icon.png` (180, full-bleed), `apple-mobile-web-app-*` metas. Files in `public/` are served before the Worker, with no config.

### 5. Motion (Emil)

- Ease-out `cubic-bezier(0.23,1,0.32,1)` for UI, drawer curve from the SDK; 150–250ms; never `ease-in`; never `transition: all`.
- Animate transform and opacity only. Don't animate from `scale(0)` (start ≥0.95 with opacity). CSS transitions over keyframes for interruptible UI.
- `prefers-reduced-motion`: drop movement, keep opacity.

### 5b. Toasts

- Only for errors, undo and invisible effects ("Link copied"). Never for results the user can see ("Signed in", "Rated", "Publication added").
- Centered in the content shell with the page gutters (and safe-area insets), max-width 360px, above the tab bar; never full width or past the edge.
- Auto-dismiss after ~3s, pause while pressed, tap or swipe to dismiss. In: fade + 8px slide up, 200ms ease-out; out: the reverse. Reduced motion: opacity only.

### 6. Native navigation

- Tab switches are instant (cached data, warm chunks). Re-tapping the active tab scrolls to top. Scroll is restored per history entry (`ScrollRestoration`); Back renders from cache.
- Sticky contextual bars (article Rate bar) sit above the tab bar: `bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom))`, and only appear when the inline control has scrolled away.

### 7. Inputs

- No `<select>` for short choices (use Segmented). Never `type="number"` for IDs/handles (use `inputMode="numeric"`). Prefix adornments are flex siblings (`PrefixInput`), never absolutely positioned over text.

### 8. Lists and performance

- Long lists: native momentum scroll (no JS scroll), `content-visibility: auto` for off-screen sections when lists grow, lazy images with `sizes`.
- Budget for a mid Android: no layout-triggering animation, no per-frame React state while dragging (write `transform` directly), debounce live search (180ms) and abort stale requests.

### 9. Version skew (deploys while a tab is open)

- Workers static assets serve only the current build, so an open tab's lazy chunks vanish on deploy. Phones keep tabs alive for days.
- A missing `/assets/*` must be a **404**, never the HTML shell (`not_found_handling: "none"`; the Worker renders page routes itself). Otherwise Safari reports "'text/html' is not a valid JavaScript MIME type".
- HTML shell is `max-age=0, must-revalidate`.
- Every dynamic import goes through `recoverChunk` (route `lazy`, React.lazy) and `vite:preloadError` → `reloadOnce()` (one hard reload per build id). The root `ErrorBoundary` (`RouteError`) shows "Stxcks was updated · Reload", never the raw router error.

## Checklist

| #   | Check                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------- |
| M1  | Typing never unmounts or refocuses the input; same DOM node across `?q=` updates                           |
| M2  | Search entry focuses synchronously in the tap; keystrokes typed during navigation are kept                 |
| M3  | Inputs ≥16px on phones; correct type/inputMode/enterKeyHint/autocomplete                                   |
| M4  | `interactive-widget=resizes-content`; nothing essential only reachable behind the keyboard                 |
| M5  | Targets ≥44px (explicit px)                                                                                |
| M6  | `:active` press feedback; no hover-only affordances                                                        |
| M7  | `touch-action: manipulation`, tap highlight off, no text selection on controls                             |
| M8  | Gesture surfaces set `touch-action`; pointer capture; multi-touch safe                                     |
| M9  | Sheets: velocity dismiss, rubber-band, dvh cap, internal scroll, pinned footer                             |
| M10 | No swipe-back hijack; overscroll contained on inner scrollers                                              |
| M11 | `dvh`/`svh` only; safe-area insets on top/bottom chrome                                                    |
| M12 | theme-color follows forced theme; manifest + apple-touch-icon served statically                            |
| M13 | Motion: ease-out, ≤250ms, transform/opacity, no scale(0), reduced-motion                                   |
| M14 | Re-tap tab scrolls to top; scroll restored on Back; cached data instant                                    |
| M15 | Sticky action bars clear the tab bar + home indicator                                                      |
| M16 | No horizontal page scroll at 320–430px                                                                     |
| M17 | Horizontal shelves snap and bleed; images lazy with `sizes`                                                |
| M18 | Hardware-only items listed in the audit as "needs device"                                                  |
| M20 | Document height is static while scrolling to the end (layout-shift e2e passes in Chromium + WebKit)        |
| M21 | Toasts: only errors/undo/invisible effects; centered in the shell, ≤360px, auto-dismiss, swipe/tap         |
| M22 | Sheets slide up/down on phones; dialogs scale+fade in, close instantly                                     |
| M19 | Version skew: `/assets/*` miss is 404; chunk failure reloads once per build, then a friendly update screen |

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"mobile-web"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- `src/client/components/Layout.tsx` (SearchBox, openSearch, TabBar), `src/client/ui/Sheet.tsx`, `src/client/components/avatar-editor.tsx`, `src/client/styles/app.css`, `src/client/root.tsx`
- Audit: `docs/audit/mobile-web.md`
