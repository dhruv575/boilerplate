---
name: react-design
description: React component and UI design rules for the web client (React Router framework mode with SSR, React 19, TanStack Query, UI SDK, Tailwind tokens). Use when creating or editing anything under src/client: components, pages, hooks, styles, copy, or UI SDK usage; and when reviewing a client diff for state, effects, accessibility or visual consistency.
---

# React design

Visual language and React practices. Component reuse and polish live in the `ui` skill. Pages are server-rendered by React Router, then hydrated: no Server Components or `next/*`, and no browser APIs during render.

## Rules

- **UI SDK only through wrappers** in `src/client/ui/*`; a new primitive gets a wrapper first.
- **Compose with children and slots, not flags** (`<PubRow action={<FollowButton … />} />`, not `showFollow`). Never define components inside components; `React.lazy` at module scope.
- **Keys are record identity** (`a.id`), never the index or the value being edited.
- **State.** Colocate it; shareable state goes in the URL; server data lives in the query cache. Derive during render; effects only for external systems; user writes in handlers. Functional updates; lazy initial state; memo only when measured (memoize context values).
  - Do: `const fresh = isNew(a.publishedAt)`. Don't: `useEffect(() => setFresh(isNew(a.publishedAt)), [a])`.
- **Numeric `&&` guard**: `{count > 0 && …}`, not `{count && …}`.
- **Bundles.** Specific entry imports (`@ui-sdk/react/avatar`), code-split routes and conditional UI, heavy libraries out of shared chrome.
- **Visual.** Tokens only (`text-muted`, `bg-surface`; no hex or `gray-500`). Geist, existing type scale, `num` for figures. Sentence case; no eyebrows, overlines or tracked uppercase. No decorative shadows, gradients or glows. One easing (`var(--ease)`), 150–250 ms, transform/opacity, no `transition: all`. Radii from tokens. Inline metadata separates with `<Sep />` or `" | "`, never `·`/`•` (`app/no-dot-separator`).
  - Do: `className="text-[13px] text-muted"`. Don't: `className="text-xs uppercase tracking-widest text-gray-400 shadow-lg"`.
- **Accessibility.** Visible focus everywhere; labelled inputs and icon buttons; AA contrast in both themes; `button` for actions, `Link` for navigation, one `h1`, landmarks; state not color-only (`aria-pressed`, `aria-current`).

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

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `src/client/styles/tokens.css`, `src/client/ui/*`, `.agents/skills/ui/SKILL.md`.
