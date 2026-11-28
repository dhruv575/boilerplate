---
name: ui
description: Component architecture, reuse and the final layer of UI polish for the web client. Use before creating or changing any component, page, row, card, header, action row, empty state, form, sheet or list; when two screens show the same thing differently; when a screen "looks off", feels cluttered, wraps at phone width, or has a duplicated pattern; and for every polish or design-review pass. Find the owning component first (`bun run ui:find <term>`), then apply the polish rules and checklist U1–U30.
---

# UI: reuse first, then polish

Two jobs. **Architecture:** one component per pattern, found before it is built. **Polish:**
the last layer that turns a correct screen into one that feels finished. The visual
language itself (tokens, type, separators glyph, shadows, easing) lives in `react-design`;
touch, sheets, keyboard and toasts mechanics in `mobile-web`; loading, optimistic updates and
layout shift in `web-responsiveness`. This skill references those rules instead of
repeating them.

## 1. Find the owner before you build

```sh
bun run ui:find "empty state"      # name, file, doc comment and className text; all terms must match
bun run ui:find row stars --json   # machine-readable
bun run ui:find --all              # the whole inventory, most-used first
```

- **Search before creating.** Run `ui:find` with two or three phrasings of the pattern ("back header", "back button", "h1 back"). No result is not proof; also grep the screen that already shows the thing.
- **Read the owner and its callers** before changing it. A prop change affects every caller.
- **Extend the owner** (a prop, a slot, a named variant) instead of copying it. Copy-then-tweak is how two screens drift apart.
- **Report** in your summary which owner you reused, or why a distinct component was needed.
- Do: `<RatedRow a={a} />` on both the profile and the full ratings list. Don't: a hand-built "title + stars + note" `<li>` on one screen and `ArticleRow` + extra markup on another.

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

Keep this table current: a new shared component adds a row in the same change. It also needs an entry in the design canvas registry (`src/client/canvas/registry.tsx`: its variants, sizes and forced states), or `bun run check` fails (U31).

## 3. Component rules

- **One component per pattern.** If two screens render the same entity, they render the same component. Differences are props or slots, not a fork. A screen and its skeleton share the presentation (web-responsiveness).
- **Same entity, same screen for owner and visitor.** An entity's page (a profile, a list, a document) is one component. Owner-only controls (edit, settings, requests, checklists) are layered in with `owner &&`; visitor-only ones (follow, add friend, sign-up) likewise. Never two layouts. Cautionary example: a "Me" page with a plain-text activity list and a public profile with covered rows drifted for months until merged into `ProfileScreen`; an e2e now asserts both render the same sections and rows.
- **Variants, not one-offs.** A new look for an existing component is a named variant (`variant="ghost"`, `size="sm"`, `compactRow`) beside the owner, not a `className` override at one call site. Call-site `className` is for layout (margins, width, grid placement), not for color, radius or type.
- **Compose with slots.** `action`, `more`, `children` slots beat boolean flags (`showFollow`, `isProfile`). react-design covers composition mechanics.
- **No raw `<button>`, `<input>`, `<textarea>`, `<select>` styling outside `ui/`.** A raw `<button>` in a component is fine only with `buttonClass(...)` or as a deliberately custom control documented in the owner (tab bar item, row toggle). No raw colors anywhere outside `ui/` and tokens (react-design D9).
- **Where new things go.** Domain-free and reusable → `src/client/ui/` (and wrap any SDK piece there). Knows articles/users/publications → `src/client/components/`. Used by one page only → keep it in that page file, at module scope; promote it when a second caller appears.
- **How to add a variant.** Add it to the owner's variant union and class map, give it a sentence on when to use it, update every caller that was faking it with overrides, and add it to the table above if it is a new need.
- **Delete what you replace.** A merge leaves no dead component, export or CSS behind. `bun run ui:find --all` shows `0 caller files` for candidates.

## 4. Polish rules

### Hierarchy and actions

- **The primary action is visually primary and above the fold.** One primary button per screen region; secondary actions are `secondary`/`ghost` and smaller. The core interaction (rate, follow, buy) is never below the content it acts on.
- **Related actions share one row of equal-height buttons.** Icon-only for universally understood actions (share, settings, close, back), always with `aria-label`. Labels short enough that the row never wraps at 390px. No orphan text-link action centered under a row.
- **A value and its control sit together.** A score and "add your score" on one row; a count and the view it summarizes one tap apart.
- **Name buttons by their result** in sentence case ("Save for later", "Add friend"). The same concept has the same name on every screen.

### Headers, heroes and chrome

- **No decorative headlines or marketing copy** that doesn't help the task. No taglines under headings, no duplicated wordmark + page title.
- **Signed-out invitations go after the content,** at the bottom, never above it.
- **No vanity stats** that can read as "0" or don't lead anywhere. Stats are tappable, lead to their own views, and fit on one line at phone width; drop the ones nobody needs.
- **Settings and low-frequency actions live behind a settings affordance** (a gear opening its own screen), not as a list at the bottom of a primary page.
- **One content shell.** Everything, hero images included, stays inside the page's content width and gutters; the header aligns to the same shell.

### Content and lists

- **Rows, not heavy cards:** thumbnail, title, metadata line separated by the shared `Sep`, hairline between rows. Rows are full-width tap targets that navigate.
- **Empty states give a next step:** `EmptyAction` with a title, an optional one-line body and a CTA (the owner's view gets the CTA; a visitor gets a sentence). Never a dashed "This is empty" box.
- **Images never show an empty grey box.** Missing or degenerate images get a generated placeholder; every image reserves its aspect ratio.
- **Nothing preselected the user didn't choose.** A rating starts empty; a segmented control with no value shows no indicator.
- **Tabs never refetch or flicker counts** (filter locally; web-responsiveness).

### Feedback and motion

- **Actions are optimistic and visibly instant**; don't toast a result already visible on screen. Toasts only for errors, undo and invisible effects (mobile-web toasts; react-design).
- **Motion has a direction:** sheets slide in from the edge they live on and slide back out; dialogs scale + fade; nothing "spawns" from nowhere. One easing, reduced motion respected (react-design D12, mobile-web §5).

### Sheets

- **Inset floating card sheets for short tasks** (rate, a note, a quick choice): `Sheet card`. A card inset ~10px from the screen edges with all corners rounded (~30px), grab handle, one left-aligned title row (the entity inline: "Note for [thumb] Name", truncating) with a close X on the same row, content straight on the card surface (borderless composer, large muted placeholder), and an equal-width Cancel | Save pair (52px, 14px radius, Save dimmed until there is a change). It sits just above the keyboard. Every stage of one task uses the same card so it reads as one surface.
- **Full-width drawers** (top corners only, centered title) for longer forms and lists (sign-up, add publication, avatar).

### Forms

- **Adornments never overlap text** (`PrefixInput` puts the prefix in flow, not absolutely positioned).
- **Confirm and destructive actions are always reachable:** sticky footers in sheets, inside the dynamic viewport and safe areas (mobile-web).

## 5. Visual check (the polish ritual)

Tests prove behaviour, not looks. For every changed screen:

1. Screenshot it at **390x664 dark** and **desktop light** (Playwright `page.screenshot` or the `mobile`/`desktop` e2e projects), signed in and signed out where it differs, and with empty and full data.
2. **Look at the images** against U1–U30. Check wrapping, alignment to the shell, button heights in a row, separators, empty states, and anything owner/visitor-specific.
3. Fix, re-shoot, repeat until nothing on the list fails. Keep the final shots in `docs/design/<round>/` when the change is a redesign.

### Design canvas (dev only)

`bun run dev`, then open `/canvas`: every screen and state (signed in/out, empty, loading, error, sheets open) as real routes in phone and desktop frames, plus the component sheet (`/canvas/components`) driven by `src/client/canvas/registry.tsx`. Frames get deterministic data from fixtures (`?fixture=<name>`, `src/client/canvas/fixtures.ts`), so no database is needed.

- **Review a visual change across the app at once:** `bun run shots:canvas` writes `docs/design/canvas/*.png` (board, one image per section, theme panel, presets). Look at them against this checklist.
- **Change the look with tokens, not components:** edit colors (light and dark), font, radius, density and type scale in the docked theme panel; frames update live and contrast warnings show AA failures. Save writes `src/client/styles/tokens.css` (only that file); then re-run `shots:canvas`.
- **New screen or state:** add a scenario to `src/client/canvas/scenarios.ts` (and fixture data if needed). **New component or variant:** add it to the registry (U31). `bun run e2e:canvas` fails on any frame with console errors or horizontal overflow.

## 6. Accessibility baseline

react-design D13–D16 and mobile-web own the details. Minimum for any component: a real `button` for actions and `Link` for navigation; icon-only controls have `aria-label`; one `h1` per screen and sections labelled by their `h2` (`aria-labelledby`); 44px targets on touch; state not by color alone (`aria-pressed`, `aria-current`, text next to stars); skeleton samples `inert` and one status per region.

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

## Enforcement

Most checklist items are automated. `lint/coverage.json` (key `"ui"`) names the lint rule, test or check script behind each id; `bun run check:skills` prints the % automated. Lint messages cite these ids: follow the fix they give. Items marked `manual` there still need your judgment.

## References

- `scripts/ui-find.ts` (`bun run ui:find`): inventory search over `src/client/ui` and `src/client/components`
- `.agents/skills/react-design/SKILL.md`: visual language (tokens, type, separators, shadows, easing), React state/effects, accessibility details
- `.agents/skills/mobile-web/SKILL.md`: touch targets, sheets, keyboard, safe areas, toasts mechanics
- `.agents/skills/web-responsiveness/SKILL.md`: skeletons, optimistic updates, cache, layout shift
- `docs/audit/ui.md`: latest audit against U1–U30
- Cosign `cosign-ui` skill (find the owner first: `ui:find`/`ui:show`, extend the owner, keep variants beside it, render affected stories, report the owner reused) and Cosign `design.md` (hierarchy, copy, controls and feedback)
