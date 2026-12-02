---
name: ui
description: Component architecture, reuse and the final layer of UI polish for the web client. Use before creating or changing any component, page, row, card, header, action row, empty state, form, sheet or list; when two screens show the same thing differently; when a screen "looks off", feels cluttered, wraps at phone width, or has a duplicated pattern; and for every polish or design-review pass. Find the owning component first (`bun run ui:find <term>`), then apply the polish rules and checklist U1–U31.
---

# UI: reuse first, then polish

Visual language lives in `react-design`, touch/sheet/toast mechanics in `mobile-web`, loading and optimistic updates in `web-responsiveness`.

## 1. Find the owner before you build

Run `bun run ui:find "<term>"` with two or three phrasings (`--all` for the whole inventory). Read the owner and its callers, extend it with a prop, slot or named variant instead of copying it, and say in your summary which owner you reused.

- Do: `<RatedRow a={a} />` on both screens. Don't: a hand-built "title + stars + note" `<li>` on one screen.

## 2. Inventory (where things live)

`src/client/ui/` holds **primitives**: framework/SDK wrappers and domain-free building blocks. Only these files import the UI SDK (react-design D1). `src/client/components/` holds **app components** that know the domain. Pages in `src/client/pages/` compose them and own data fetching and routing.

| Need                                  | Use                                                                                   | Not                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------- |
| Button / link styled as button        | `Button`, or `buttonClass(variant, size, extra)` on `Link`/`button` (`ui/primitives`) | ad-hoc `rounded border px-3 …` classes |
| Icon                                  | `Icon name=…` (add a path to the union)                                               | inline `<svg>` in a page               |
| Inline metadata separator             | `Sep`                                                                                 | literal glyphs                         |
| Stars                                 | `StarRow` (a given rating), `AvgStars` (average), `StarPicker` (input)                | custom star loops                      |
| Avatar / cover image                  | `Avatar`, `Cover` (generated fallback built in), `PubMark` (a publication's logo)     | `<img>` with a grey box                |
| Change a profile photo                | `AvatarEditor` (`components/avatar-editor`)                                           | a second file picker                   |
| Text input / prefix / multi-line      | `TextInput`, `PrefixInput`, `TextArea` (`ui/text-input`)                              | raw `<input>`/`<textarea>`             |
| Tabs / segmented choice               | `PillTabs`, `Segmented` (`ui/tabs`)                                                   | a hand-rolled radiogroup               |
| Sheet / dialog                        | `Sheet` (`ui/Sheet`); `card` for short tasks                                          | SDK Drawer/Dialog directly             |
| Sheet title with an entity            | `SheetEntityTitle` ("Note for [cover] Title", `components/rate-flow`)                 | centered title + a preview block       |
| Composer in a card sheet              | `TextArea variant="bare"` + `Button size="sheet"` pair                                | a boxed textarea in a short-task sheet |
| Toast                                 | `notify()` (`ui/Toaster`)                                                             | custom banners                         |
| Spinner, drawn check, empty state     | `Spinner`, `DrawnCheck`, `EmptyAction` (`ui/feedback`)                                | dashed "nothing here" boxes            |
| Loading                               | `MeasuredSkeleton` over the real component + `components/samples.ts`                  | grey divs, spinners                    |
| Animated number                       | `Ticker` (`ui/motion`, article chunk only)                                            | —                                      |
| Article in a list / rail              | `ArticleRow`, `ArticleTile` (+ `…Skeleton`)                                           | per-page row markup                    |
| One reader's rating of an article     | `RatedRow` (+ `RatedRowSkeleton`)                                                     | row + extra stars markup               |
| Publication / person in a list        | `PubRow`, `PersonRow` with an `action` slot                                           | per-page rows                          |
| Prefetching link                      | `ArticleLink`, `PubLink`, `PrefetchLink`                                              | bare `Link` to detail pages            |
| Profile header / stats                | `ProfileHeader`, `profileStats`                                                       | —                                      |
| A person's profile (owner or visitor) | `ProfileScreen`                                                                       | a second "my page" layout              |
| Pushed screen header                  | `BackHeader` (Back + h1 + optional trailing slot)                                     | per-page back buttons                  |
| Follow / friend action                | `FollowButton`, `FriendButton`                                                        | inline API calls in pages              |
| Signed-out invitation                 | `SignUpCard` (after content)                                                          | hero banners                           |
| Count badge (pending requests)        | `Badge` (`components/friends`)                                                        | a red dot per page                     |
| Page head tags on SPA navigation      | `Seo` (`components/Seo`)                                                              | `document.title` in an effect          |

Keep this table current: a new shared component adds a row in the same change. It also needs an entry in the design canvas registry (`src/client/canvas/registry.tsx`: its variants, sizes and forced states), or `bun run verify` fails (U31).

## 3. Rules

- **Components.** One component per pattern; owner and visitor views are one component with `owner &&` extras. New looks are named variants on the owner; call-site `className` is for layout only. Slots over boolean flags. No raw control styling or raw colors outside `ui/`. Domain-free pieces in `ui/`, domain pieces in `components/`, single-use helpers at module scope in the page. Delete what you replace.
- **Hierarchy.** One primary action per region, above the fold. Related actions in one row of equal-height buttons that never wraps at 390px; icon-only only for universal actions, with `aria-label`. A value sits with its control. Labels name the result, in sentence case.
- **Chrome.** No decorative headlines or taglines; signed-out invitations after the content; stats only when useful and tappable; settings behind a gear; everything inside one content shell.
- **Content.** Rows over cards, separated by `Sep`; full-width tap targets; `EmptyAction` with a next step; images reserve ratio with a generated fallback; nothing preselected; tabs filter locally.
- **Feedback.** Optimistic, no toast for a visible result. Sheets slide from their edge; dialogs scale + fade. Short tasks use the inset card sheet (entity title row + close, borderless composer, equal Cancel | Save); longer forms use full-width drawers.
- **Forms.** Adornments never overlap text (`PrefixInput`); confirm/destructive actions always reachable.

## 4. Visual check

Screenshot every changed screen at 390x664 dark and desktop light (signed in/out, empty/full), look against the checklist, fix, re-shoot. `bun run shots:canvas` renders the whole design canvas (`/canvas` in dev) into `docs/design/canvas/`. New screen or state: a scenario in `src/client/canvas/scenarios.ts`; new component or variant: a registry entry (U31).

## Checklist

Reuse and architecture

- [ ] U1 Ran `bun run ui:find` (2+ phrasings) before creating a component; reused or extended the owner
- [ ] U2 One component per pattern: no two screens render the same entity with different markup
- [ ] U3 Owner and visitor views of an entity are one component with layered extras
- [ ] U4 New looks are named variants on the owner; call-site `className` only for layout
- [ ] U5 No raw `<button>`/`<input>`/`<textarea>`/`<select>` styling or raw colors outside `ui/` (raw button only with `buttonClass` or a documented custom control)
- [ ] U6 SDK imported only in `ui/`; domain-free pieces in `ui/`, domain pieces in `components/`, single-use helpers at module scope in the page
- [ ] U7 Replaced components, exports and CSS are deleted (no `0 caller files` leftovers)
- [ ] U8 The inventory table lists any new shared component

Hierarchy and actions

- [ ] U9 One visually primary action per region, above the fold; secondary actions quieter
- [ ] U10 Related actions in one row of equal-height buttons; nothing wraps at 390px
- [ ] U11 Icon-only only for universal actions, each with `aria-label`; no orphan text-link actions
- [ ] U12 A value and its control sit together
- [ ] U13 Button labels name the result, sentence case, same name for the same concept everywhere

Headers and chrome

- [ ] U14 No decorative headlines, taglines or duplicated wordmark + title
- [ ] U15 Signed-out invitations after the content
- [ ] U16 Stats are useful, tappable to their own views, on one line; no vanity "0" stats
- [ ] U17 Settings and rare actions behind a settings affordance, not listed on a primary page
- [ ] U18 Everything (incl. hero images) inside the content shell; header aligned to it

Content

- [ ] U19 Rows over cards; metadata separated by the shared separator component only
- [ ] U20 Rows are full-width tap targets that navigate
- [ ] U21 Empty states use `EmptyAction` with a next step; no dashed boxes
- [ ] U22 Images reserve aspect ratio and fall back to a generated placeholder
- [ ] U23 Nothing preselected the user didn't choose
- [ ] U24 Tabs filter locally; counts never flicker

Feedback, motion, forms

- [ ] U25 Actions optimistic and instant; no toast for a visible result
- [ ] U26 Short tasks use the inset card sheet (title row with entity + close, borderless composer, equal Cancel | Save); sheets slide from their edge and back; dialogs scale + fade; nothing spawns; one easing; reduced motion
- [ ] U27 Input adornments never overlap text
- [ ] U28 Confirm/destructive actions always reachable (sticky footer, dvh, safe areas)

Verification

- [ ] U29 Screenshots at 390x664 dark and desktop light for every changed screen, looked at and fixed
- [ ] U30 Accessibility baseline (labels, one h1, labelled sections, 44px targets, state not color-only)
- [ ] U31 Every ui/ and shared component (and every inventory row) has a design canvas registry entry with its variants and states

Lint rules (`app/…`) and tests cite these ids; follow the fix the message gives.

References: `scripts/ui-find.ts`, `src/client/canvas/registry.tsx`, `docs/audit/ui.md`.
