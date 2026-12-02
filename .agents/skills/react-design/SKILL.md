---

name: react-design
description: React component and UI design rules for the client (React Router framework mode with SSR, React 19, TanStack Query, UI SDK, Tailwind tokens). Use when creating or editing anything under src/client: components, pages, hooks, styles, copy, or UI SDK usage; and when reviewing a client diff for state, effects, accessibility or visual consistency.
---

# React design

Scope: visual language and React practices. Component architecture, reuse (`bun run ui:find`), owner/visitor screens and the polish rules live in the `ui` skill (U1–U30); load it alongside this one.

Pages are server-rendered by React Router (framework mode), then hydrated: no Server Components, Server Actions or `next/*`, and no browser APIs during render. Apply the
Vercel React rules that hold in the browser and skip the server-only ones.

## Components and composition

- **UI SDK only through wrappers.** Import from `src/client/ui/*` (primitives, rating, tabs, text-input, Sheet, Toaster, skeleton). Only those files import `@ui-sdk/*`. A new primitive gets a wrapper first.
- **Compose with children and props, not flags.** Prefer `<PubRow p={p} action={<FollowButton … />} />` over `showFollow` booleans. Share one presentation between the page and its skeleton (`ArticleHead`, `PubHeader`).
- **Stable component types.** Never define components inside components. Hoist small render helpers or make them real components. `React.lazy` lives at module scope.
- **Keys are record identity** (`a.id`, `p.slug`), never the array index for dynamic lists, and never the value being edited.
- Do: `const Chips = ({ names }) => …` at module scope. Don't: `function Page() { const Row = () => …; return <Row/> }`

## State and effects

- **Colocate state.** Keep it in the lowest component that needs it. Lift it only when two siblings share it. Shareable state (tab, query) goes in the URL.
- **Server data lives in the query cache**, not `useState`. Read with `useQuery(path)` and mutate through `components/shelf.ts`, which patches the cache.
- **Derive, don't sync.** Compute display values during render. No `useEffect(() => setX(f(y)))`.
- **Effects only for external systems:** media queries, timers, `matchMedia`, document title, subscriptions. User-triggered writes belong in event handlers.
- **Functional updates** when the next state depends on the previous one (`setN((n) => n + 1)`).
- **Lazy initial state** for expensive or storage-backed values (`useState(() => read())`), wrapped in try/catch.
- **Memo only when measured.** Don't wrap trivial expressions in `useMemo`/`useCallback`. Memoize context values and callbacks that are passed into memoized or context consumers (see Layout `ui`).
- **Numeric `&&` guard.** Write `{count > 0 && …}`, not `{count && …}`.
- Do: `const fresh = isNew(a.publishedAt);` Don't: `useEffect(() => setFresh(isNew(a.publishedAt)), [a])`

## Bundles (client-side Vercel rules)

- Import from the specific entry (`@ui-sdk/react/rating`), not a barrel.
- Code-split routes and conditionally needed UI (sheets, toasts, motion). Preload on intent.
- Keep heavy libraries out of shared chrome. `motion` is imported only by Article-only modules.

## Visual rules (Cosign design.md)

- **Tokens only.** Colors come from `tokens.css` utilities (`text-muted`, `bg-surface`, `border-line`). No raw hex or `gray-500` in components. Generated covers (Cover.tsx) are the one documented exception.
- **Geist Sans**, the existing type scale, and `num` for tabular figures.
- **Sentence case** for labels and buttons. No eyebrows, overlines, tracked uppercase or taglines around headings.
- **No decorative shadows, gradients, glass or glows.** The only shadow is the dialog/toast token.
- **One easing** (`var(--ease)` / `EASE`). Small transitions take 150–250 ms and animate transform or opacity only. No `transition: all`.
- **Motion has a job:** confirm an action, preserve continuity. No staggered entrances, and reading is never delayed.
- Radii come from tokens (`--radius-sm`, `--radius`, `--radius-lg`). Rows separate with `border-line`, not nested cards.
- **Separators are a vertical bar.** Inline metadata ("Publication | Nov 27, 2026 | ★ 4.0 (2)") uses `<Sep />` from `ui/primitives.tsx` (muted, even spacing, `aria-hidden`), never `·` or `•`; plain strings (titles, OG, SEO text) use `" | "`. `stxcks/no-dot-separator` fails on dot separators in code; a test covers CSS, HTML and `public/`.
- Do: `className="text-[13px] text-muted"`. Don't: `className="text-xs uppercase tracking-widest text-gray-400 shadow-lg"`

## Accessibility

- **Focus is visible** on every interactive element (global `:focus-visible` ring). Don't `outline: none` without a replacement.
- **Every input has a label** (visible or `aria-label`). Icon-only buttons have `aria-label`.
- **Contrast is AA** (4.5:1 for body text, 3:1 for large text and UI) in both themes. `text-muted` is checked against `bg`.
- **Semantics:** use `button` for actions and `Link`/`a` for navigation. One `h1` per page. Landmarks are `header`, `main`, `nav`, `aside`.
- **State is not color-only.** Use `aria-pressed`, `aria-busy`, `aria-current`, and text alongside stars.
- Dialogs trap and restore focus (UI SDK). Decorative duplicates are `aria-hidden` and `tabIndex={-1}`.

## Checklist

- [ ] D1 `@ui-sdk/*` is imported only in src/client/ui
- [ ] D2 No components defined inside components; lazy factories are at module scope
- [ ] D3 List keys are stable ids
- [ ] D4 No `useEffect` for derived state or fetching; effects only sync external systems
- [ ] D5 Server data is in the query cache; local state is colocated; shareable state is in the URL
- [ ] D6 No unmeasured `useMemo`/`useCallback`; context values are memoized
- [ ] D7 No numeric `&&` rendering `0`
- [ ] D8 Specific entry imports; heavy libraries kept out of chrome
- [ ] D9 No raw colors in components (tokens only)
- [ ] D10 Geist, sentence case, no eyebrows or uppercase labels
- [ ] D11 No decorative shadows or gradients
- [ ] D12 One easing; transitions 150–250 ms on transform or opacity; no `transition: all`
- [ ] D13 Focus visible everywhere
- [ ] D14 Inputs and icon buttons are labelled
- [ ] D15 AA contrast in light and dark
- [ ] D16 Semantic elements and one h1; state is not conveyed by color alone

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"react-design"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- C:\dev\hobbies\development_blogs\vercel\REACT-RULES.md: rerender-_, rendering-conditional-render, bundle-barrel-imports, bundle-dynamic-imports, rerender-no-inline-components, rerender-derived-state-no-effect, rerender-move-effect-to-event, rerender-functional-setstate, rerender-lazy-state-init, rerender-memo, rerender-simple-expression-in-memo (async-_/server-* skipped as Next/RSC-only)
- C:\dev\hobbies\development_blogs\vercel\ASSESSMENT.md: adopt/skip decisions for Vercel guidance
- C:\dev\a16z\cosign\design.md: headings and copy, typography, surfaces and color, controls and feedback, motion
- C:\dev\a16z\cosign\.agents\skills\cosign-web-responsiveness\SKILL.md: interaction continuity (keys, lazy identity, real links)
- `.agents/skills/ui/SKILL.md`: which component owns a pattern, variants, polish checklist
- src/client/styles/tokens.css, src/client/ui/*: the local tokens and wrappers these rules point to
