/*
 * Two-stage rating in one card sheet (docs/design/rating-interaction.md).
 *
 *   1. Rate: big stars, nothing filled for an unrated article. Tapping a star saves the
 *      rating at once (optimistic; also moves the article to Read) and advances.
 *   2. Note: Cosign iOS's note sheet (packages/ui/src/native/features/ListNoteEditor.tsx in a
 *      BottomSheet: inset card, "Note for <entity>" title row with a close button, a
 *      borderless composer, Cancel | Save of equal width). The 280 limit is silent; a counter
 *      shows only in the last 40 characters.
 *   3. Confirmation: drawn check, "Rated", your stars, then the sheet closes itself.
 *
 * The note field is mounted from the first stage (visually hidden) so the star tap can focus
 * it synchronously: iOS opens the keyboard only for focus() inside the gesture (mobile-web).
 * The sheet's title row follows the stage through `SheetEntityTitle` (Article.tsx).
 */
import { useEffect, useRef, useState } from "react";

import type { ArticleDetail } from "../../shared/types";
import { Cover } from "../ui/Cover";
import { DrawnCheck, Spinner } from "../ui/feedback";
import { Button, cx, StarRow } from "../ui/primitives";
import { STAR_WORDS, StarPicker } from "../ui/stars";
import { TextArea } from "../ui/text-input";
import { notify } from "../ui/Toaster";
import { saveRating, useUi } from "./shelf";

const NOTE_MAX = 280;
export type Stage = "stars" | "note" | "done";

/** Sheet title row: "Note for [cover] Title", one line, the title truncating. */
export function SheetEntityTitle({ prefix, a }: { prefix: string; a: ArticleDetail }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0">{prefix}</span>
      <Cover src={a.cover} seed={a.publication.name} sizes="28px" className="size-7 shrink-0 rounded-[8px]" />
      <span className="min-w-0 truncate">{a.title}</span>
    </span>
  );
}

export function RateFlow({ a, onClose, onStage }: { a: ArticleDetail; onClose: () => void; onStage?: (s: Stage) => void }) {
  const { requireSignIn } = useUi();
  const [stage, setStageState] = useState<Stage>("stars");
  const setStage = (s: Stage) => {
    setStageState(s);
    onStage?.(s);
  };
  const [stars, setStars] = useState<number | null>(a.myStars);
  const [note, setNote] = useState(a.myNote ?? "");
  const [savingNote, setSavingNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const advance = useRef<number | undefined>(undefined);
  const field = useRef<HTMLTextAreaElement>(null);

  // Timers are external: clear them if the flow unmounts mid-transition.
  useEffect(() => () => window.clearTimeout(advance.current), []);

  /** Inside the tap: focus now so iOS raises the keyboard; the field is revealed on the next stage. */
  const focusNote = () => field.current?.focus({ preventScroll: true });

  function rate(v: number) {
    if (!requireSignIn("Sign up to rate this")) return;
    const prev = stars;
    setStars(v);
    focusNote();
    saveRating(a.id, v, a.myNote).catch(() => {
      setStars(prev);
      setStage("stars");
      notify("Couldn't save your rating", "Your change was undone.");
    });
    // Let the star pop land, then move on to the note.
    window.clearTimeout(advance.current);
    advance.current = window.setTimeout(() => setStage("note"), 320);
  }

  async function saveNote() {
    if (stars == null || savingNote) return;
    setSavingNote(true);
    setError(null);
    try {
      await saveRating(a.id, stars, note.trim() || null);
      field.current?.blur();
      setStage("done");
      advance.current = window.setTimeout(onClose, 1200);
    } catch {
      setError("Couldn't save your note. Try again.");
    } finally {
      setSavingNote(false);
    }
  }

  if (stage === "done") {
    return (
      <div role="status" aria-live="polite" className="rise-in flex flex-col items-center pt-5 pb-3 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-[var(--raised)] text-success">
          <DrawnCheck className="size-6" delay={0.05} />
        </span>
        <p className="mt-3 text-[17px] font-semibold tracking-[-0.02em]">Rated</p>
        {stars != null && <StarRow value={stars} size="size-4" />}
        <p className="mt-1.5 text-[14px] text-muted">{note.trim() ? "Your note is on the article" : "On your Read shelf"}</p>
      </div>
    );
  }

  const noting = stage === "note";
  const left = NOTE_MAX - note.length;
  const unchanged = note.trim() === (a.myNote ?? "");
  return (
    <div>
      {!noting && (
        <div className={cx("pt-4 pb-2", stars === a.myStars && "rise-in")}>
          <StarPicker value={stars} onChange={rate} size="size-11" className="justify-center gap-1" />
          <p className={cx("mt-2 text-center text-[15px]", stars ? "text-fg" : "text-muted")} aria-live="polite">
            {stars ? STAR_WORDS[stars] : "Tap a star to rate"}
          </p>
          {a.myStars != null && (
            <div className="mt-2 flex justify-center gap-5 text-[14px]">
              <button
                type="button"
                className="min-h-[44px] text-muted hover:text-fg"
                onClick={() => {
                  focusNote();
                  setStage("note");
                }}
              >
                {a.myNote ? "Edit note" : "Add a note"}
              </button>
              <button
                type="button"
                className="min-h-[44px] text-muted hover:text-danger"
                onClick={async () => {
                  const prev = stars;
                  setStars(null);
                  try {
                    await saveRating(a.id, null, null);
                    onClose();
                  } catch {
                    setStars(prev);
                    notify("Couldn't remove your rating");
                  }
                }}
              >
                Remove rating
              </button>
            </div>
          )}
        </div>
      )}
      <form
        aria-hidden={!noting}
        className={noting ? "rise-in" : "pointer-events-none fixed top-0 left-0 h-px w-px overflow-hidden opacity-0"}
        onSubmit={(e) => {
          e.preventDefault();
          if (!unchanged) void saveNote();
        }}
      >
        {stars != null && (
          <p className="-mt-0.5 flex items-center gap-2 text-[13px] text-muted">
            <StarRow value={stars} size="size-3.5" />
            {STAR_WORDS[stars]}
          </p>
        )}
        <label htmlFor={`note-${a.id}`} className="sr-only">
          Public note on {a.title}
        </label>
        <TextArea
          ref={field}
          id={`note-${a.id}`}
          variant="bare"
          tabIndex={noting ? undefined : -1}
          value={note}
          maxLength={NOTE_MAX}
          rows={3}
          enterKeyHint="done"
          placeholder="What made this worth reading?"
          className="mt-5"
          onChange={(e) => {
            setNote(e.currentTarget.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !unchanged) void saveNote();
          }}
        />
        <div className="mt-2 flex min-h-5 items-center justify-end text-[12px]">
          {left <= 40 && (
            <span className={cx("num", left <= 10 ? "text-fg" : "text-muted")} aria-live="polite">
              {left}
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-1 text-[13px] text-danger">
            {error}
          </p>
        )}
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Button size="sheet" className="w-full" onClick={onClose} disabled={savingNote} tabIndex={noting ? undefined : -1}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sheet"
            className="w-full disabled:opacity-35"
            disabled={savingNote || unchanged}
            aria-busy={savingNote}
            tabIndex={noting ? undefined : -1}
          >
            {savingNote && <Spinner className="size-4" />}
            Save
          </Button>
        </div>
      </form>
    </div>
  );
}
