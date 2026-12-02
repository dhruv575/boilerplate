---
name: mobile-web
description: Make the web client feel like a native iPhone/Android app in mobile Safari and Chrome. Use when adding or changing anything a phone user touches: inputs and search, sheets, tab bar and navigation, sticky bars, gestures, horizontal shelves, viewport/safe-area layout, motion, icons and PWA metadata; and whenever someone reports "loses focus", "keyboard closes", "zooms in", "jumps", "laggy tap", "stuck hover", or "doesn't feel native".
---

# Mobile web (native feel)

Chrome device emulation is **not** a phone: keyboard, sticky hover, rubber-banding, safe areas and tap delay need hardware. Say which checks did.

## Rules

- **Focus and keyboard.** An input being typed in never unmounts: no `key` tied to the value or URL, no Suspense/skeleton swap around it; `?q=` updates use `navigate(..., { replace: true })`. iOS opens the keyboard only for `focus()` inside the tap, so focus an always-mounted proxy (`openSearch()` in Layout.tsx) and keep the destination route non-lazy. Debounced URL echoes never overwrite newer typing. Inputs ≥16px; set `type`, `inputMode`, `enterKeyHint`, `autoComplete`/`autoCapitalize`. Never `maximum-scale`/`user-scalable=no`. Viewport has `interactive-widget=resizes-content`; never put the only submit in a bottom bar.
  - Do: `<SearchBox autoFocus />` once per screen. Don't: `<input key={q} />`, `setTimeout(() => input.focus(), 300)`.
- **Touch.** Targets ≥44×44 CSS px (`min-h-[44px]`; `h-11` is 41px here). `.press` `:active` feedback; no hover-only affordances. `touch-action: manipulation`, tap highlight off, `user-select: none` on controls only. Gesture surfaces declare `touch-action`, use pointer capture and ignore extra pointers.
- **Sheets.** UI SDK Drawer (`ui/Sheet.tsx`): velocity dismiss, rubber-band, height ≤ `100dvh`, internal scroll with `overscroll-behavior: contain`, primary actions in the pinned footer above the safe area. Short tasks use the inset floating card riding `--keyboard-inset`. `Sheet` mounts closed and opens next frame so it visibly slides. Never hijack edge swipe-back. Shelves: `overflow-x-auto snap-x snap-mandatory`, bleed to the edge, `data-scroll-lock`.
- **Viewport.** `viewport-fit=cover`, `env(safe-area-inset-*)` on chrome, `dvh`/`svh`, never `100vh`. Document height stays static while scrolling: no safe-area insets in page padding, no `dvh` on content, nothing mounted by scroll position, lazy elements reserve size (`e2e/layout-shift.spec.ts`). `theme-color` follows forced theme; files in `public/` (manifest, `apple-touch-icon.png`) are served before the Worker with no config.
- **Motion.** Ease-out, 150–250ms, transform/opacity only, start at ≥0.95 scale (never `scale(0)`), no `transition: all`; reduced motion keeps opacity only.
- **Toasts.** Only errors, undo and invisible effects ("Link copied"). Centered in the shell, ≤360px, above the tab bar, auto-dismiss ~3s, tap/swipe to dismiss.
- **Navigation.** Tab switches are instant from cache; re-tapping the active tab scrolls to top; `ScrollRestoration` on Back. Sticky bars sit at `calc(var(--tabbar-h) + env(safe-area-inset-bottom))`.
- **Inputs.** `Segmented`, not `<select>`, for short choices; `inputMode="numeric"`, never `type="number"` for IDs; prefixes are flex siblings (`PrefixInput`).
- **Performance.** Native scroll, lazy images with `sizes`, no per-frame React state while dragging, debounced search (180ms) that aborts stale requests.
- **Version skew.** A missing `/assets/*` is a 404, never the HTML shell; the shell is `max-age=0, must-revalidate`; dynamic imports go through `recoverChunk`, `vite:preloadError` reloads once per build, then `RouteError` shows a friendly update screen.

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

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `src/client/components/Layout.tsx`, `src/client/ui/Sheet.tsx`, `src/client/styles/app.css`, `src/client/root.tsx`.
