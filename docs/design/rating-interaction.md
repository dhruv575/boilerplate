# Rating interaction: what we took from Cosign's cosign and connect

## What Cosign's iOS app actually does

The iOS app is Expo / React Native. The shell is in `C:\dev\a16z\cosign\apps\cosign-mobile`, and the cosign and connect UI is in `C:\dev\a16z\cosign\packages\ui\src\native\`. Below, `native/` means `packages/ui/src/native/`. The feel is restrained: no button-to-checkmark morph, no stroke-drawn check, and no animated counts. It comes from a few quiet, precise cues:

| Cue | Cosign (file) | Detail |
| --- | --- | --- |
| Press | `native/ControlPressable.native.tsx:18,23` | Scale to 0.98 in 100ms, back in 130ms, respecting `ReduceMotion.System` |
| Busy | `native/index.tsx:950–1050` (`Button`) | `busy` swaps the icon for a small loader and **keeps the label**. Dims to 0.55 when disabled |
| States and copy | `native/features/CompanySignal.tsx:37–42,124` | "Connect" → "Request sent" (disabled) → "Connected" → "Message". A received request accepts in one tap |
| Sheet | `native/index.tsx:109–134` | Slides up (none under Reduce Motion), fades in over 160ms, springs back after a short drag (`damping 28, stiffness 280`), height changes in 180ms |
| Confirmation | `native/features/GiveCosignSheet.tsx:44,69–79` | Submit says "Cosign". On success the form is **replaced** by an avatar and "Cosigned {name}" (`accessibilityLiveRegion="polite"`), and the sheet **closes itself after 1200ms** |
| Undo | `native/features/UndoNotice.tsx` | A quiet "Undo" with an announcement, used for list removals |
| Haptics | `apps/cosign-mobile/src/haptics.native.ts` | `success` after connect or cosign, `error` on failure, `selection` for list toggles (`CompanySignal.tsx:103–105`, `ProfileActions.tsx:189–192`) |
| Optimism | `CompanySignal.tsx:38–39` | Not optimistic. A pending ref blocks double taps, and local `sent` / `added` flags flip the label right after success |
| Color | `assets/design/tokens.css` | `success` is #047857 in light and #34d399 in dark. Buttons stay secondary (surface and foreground), not green |

## How Stxcks translates it to the web

| Surface | Behavior | Code |
| --- | --- | --- |
| Row "Want to read" | Press scale. **Optimistic** flip to a filled surface "✓ Want to read". While the request runs, a spinner replaces the icon and the label stays. On success a check **draws itself** (220ms), which stands in for the haptic. On failure the cache is refetched (rollback) and a toast says "Your change was undone". Width changes animate (`layout`, 200ms) | `src/client/components/articles.tsx` (`ShelfAction`) |
| Stars | Each newly filled star pops with a spring (`stiffness 520, damping 18, mass 0.6`, from a scale of 0.6), staggered 35ms left to right, like a count landing. Hover lifts a star to 1.08 and a tap presses it to 0.92 | `src/client/ui/primitives.tsx` (`AnimatedStar`) |
| Article panel (desktop) | Every change saves immediately and optimistically. A header status reads **Saving** (spinner) → **Saved ✓** (drawn check, success color, fades after 1.6s) or **Not saved** with a rollback and toast. Announced through `aria-live="polite"` | `src/client/pages/Article.tsx` (`YourRating`), `src/client/ui/motion.tsx` (`SaveStatus`) |
| Average and counts | The average, "from N ratings" and the distribution percentages **tick** from old to new values (450ms, tabular numbers). Bars ease their width over 400ms | `Ticker` in `ui/motion.tsx`, `Distribution` in `Article.tsx` |
| Mobile rating sheet | Edit freely. **Save** keeps its label with a spinner while busy. On success the form is **replaced** by a confirmation (drawn check in a success-colored circle, "Rated", the stars, "On your Read shelf"), announced politely, and the sheet **closes itself after 1200ms**, as in `GiveCosignSheet` | `YourRating big` in `Article.tsx`, `ui/Sheet.tsx` (UI SDK Drawer) |

**Rules kept:** one easing, `cubic-bezier(0.2,0,0,1)`. UI transitions take 150–250ms; number ticks take 450ms because they report data. Under `prefers-reduced-motion` every animation becomes an instant state change (motion's `useReducedMotion`, Tailwind `motion-reduce:`). There are no shadows, and green is used only for the confirmation itself.

## Deliberate departures

- **Press scale:** Stxcks keeps its 0.96 (CSS `.press`) instead of Cosign's 0.98, because our design rules set 0.96.
- **Optimism:** Cosign waits for the server. Stxcks updates optimistically with rollback, because rating and shelving are cheap, reversible and personal.
- **Haptics:** the web has no reliable haptics on iOS, so the drawn check and the star pop are the "you did it" cue.

## Two-stage rating (November 2026 revision)

Users on iPhone reported two problems. The sheet opened with one star filled and "Shelved" selected on an unrated article. And stars, shelf, note and Save all sat on one screen. The flow is now two stages, in `src/client/components/rate-flow.tsx`, used in both the mobile sheet and the desktop panel:

1. **Rate.**
   - Big stars (`ui/stars.tsx` `StarPicker`) under a small preview of the article.
   - Nothing is filled until you choose. Hover preview applies to a mouse pointer only, never to focus or touch.
   - The old UI SDK Rating lit star 1 when the drawer moved focus into it. The Segmented control left its indicator on the last item when the value was null; it is now hidden for null.
   - Tapping a star saves optimistically and moves the article to Read. After a 320ms star "pop" it advances.
   - Copy under the stars: "Tap a star to rate", then the Goodreads-style words ("It was amazing").
2. **Note.** Modeled on Cosign's list-item note editor (`packages/ui/src/native/features/ListNoteEditor.tsx`, `Field appearance="note"`):
   - The sheet title becomes "Add a note", with a back chevron to the stars.
   - The article is shown with your stars above the field.
   - The field uses `.note-field` in `app.css`: 12px radius, 16/24 type, 14px padding, min-height 132, and a focus ring of a darker border plus a 3px 10% halo.
   - Placeholder: "What made it worth reading?" (Cosign iOS uses "What makes this worth recommending?").
   - A quiet "Public, shown with your rating" line, plus a tabular `n/280` counter that turns foreground-coloured in the last 20 characters.
   - **Skip** and **Save** sit side by side at equal width, as in Cosign iOS. Save keeps its label with a spinner while busy. Cmd/Ctrl+Enter saves.
3. **Confirmation.** A drawn check, "Rated", your stars, and a status line. The sheet closes itself after 1200ms. The desktop panel stays on the confirmation and offers "Edit note".

Stages enter with Cosign's onboarding rise (260ms, `cubic-bezier(0.23,1,0.32,1)`, 14px). The shelf is now secondary:
- Desktop: a "Shelf" segmented control under the rating panel.
- Mobile: a "Want to read" button next to "Rate". Rating files the article under Read automatically.

Recordings: `docs/design/r5/rating-flow-mobile-dark.mp4` and `rating-flow-desktop-light.mp4`. Stills: `docs/design/r5/rate-*.png`.

## One card sheet, Cosign's note sheet (round 11)

Superseded parts of the revision above: the panel variant, the boxed note field, Skip, the counter line and the article preview block are gone.

- **Card sheet.** Both stages live in `Sheet card` (`ui/Sheet.tsx`), Cosign iOS's `BottomSheet` shape (`packages/ui/src/native/index.tsx`: `marginHorizontal 8, marginBottom 8, borderRadius 30`, grab 32x4, title row with a close X): an inset floating card 10px from the screen edges, all corners 30px, above the keyboard (the SDK drawer viewport follows the visual viewport).
- **Title row** follows the stage: "Rate [cover] Title", "Note for [cover] Title" (`SheetEntityTitle`, one line, the title truncates), close X at the right. No separate centered title, no preview block.
- **Note.** A small stars line ("★★★★☆ Really liked it") under the title, then a borderless composer (`TextArea variant="bare"`: 22/30, muted placeholder "What made this worth reading?", auto-grows, 40dvh cap). The 280 limit is silent; the remaining count appears only in the last 40 characters. Footer: **Cancel** (outlined) and **Save** (filled, dimmed until the note changes) at equal width, 52px, 14px radius (`Button size="sheet"`). Cancel closes; the rating is already saved.
- **Keyboard.** The note field is mounted (visually hidden) from the star stage, so the star tap focuses it synchronously and iOS raises the keyboard; it is revealed when the stage advances.
- **Save for later is a bookmark** (`shelf.saved_at`, `PUT /api/articles/:id/saved`), independent of Read. Rating marks Read and never touches it; the action row is Rate (or "★ 4"), Read ↗, Save for later / Saved ✓, Share.

Stills and video: `docs/design/r11/`.
