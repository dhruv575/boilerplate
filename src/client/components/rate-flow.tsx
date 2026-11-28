/*
 * Two-stage rating (docs/design/rating-interaction.md).
 *
 *   1. Rate: big stars, nothing filled for an unrated article. Tapping a star saves the
 *      rating at once (optimistic; also moves the article to Read) and advances.
 *   2. Note: modeled on Cosign's list-item note editor (packages/ui/src/native/features/
 *      ListNoteEditor.tsx + Field appearance="note"): the item above, a 16/24 multiline
 *      field with a 12px radius, a quiet n/280 counter, Skip and Save side by side.
 *   3. Confirmation: drawn check, "Rated", your stars, then the sheet closes itself.
 *
 * Same component in the mobile sheet and the desktop side panel ("panel" variant).
 */
import { useEffect, useRef, useState } from "react";
import type { ArticleDetail } from "../../shared/types";
import { Cover } from "../ui/Cover";
import { DrawnCheck, Spinner } from "../ui/feedback";
import { Button, cx, Icon, StarRow } from "../ui/primitives";
import { STAR_WORDS, StarPicker } from "../ui/stars";
import { notify } from "../ui/Toaster";
import { saveRating, useUi } from "./shelf";

const NOTE_MAX = 280;
export type Stage = "stars" | "note" | "done";

export function RateFlow({
  a,
  variant,
  onClose,
  onStage,
  initialStars,
  trailing,
}: {
  a: ArticleDetail;
  variant: "sheet" | "panel";
  onClose?: () => void;
  /** The sheet owns its title; it follows the stage so there's one heading per screen. */
  onStage?: (s: Stage) => void;
  /** Already rated from the page's inline stars: open straight on the note stage. */
  initialStars?: number;
  /** Panel only: shown at the right end of the star row (the community average). */
  trailing?: React.ReactNode;
}) {
  const { requireSignIn } = useUi();
  const [stage, setStageState] = useState<Stage>(initialStars ? "note" : "stars");
  const setStage = (s: Stage) => {
    setStageState(s);
    onStage?.(s);
  };
  const [stars, setStars] = useState<number | null>(initialStars ?? a.myStars);
  const [note, setNote] = useState(a.myNote ?? "");
  const [savingNote, setSavingNote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const advance = useRef<number | undefined>(undefined);
  const sheet = variant === "sheet";

  // Timers are external: clear them if the flow unmounts mid-transition.
  useEffect(() => () => window.clearTimeout(advance.current), []);

  function rate(v: number) {
    if (!requireSignIn("Sign up to rate this")) return;
    const prev = stars;
    setStars(v);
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
      finish();
    } catch {
      setError("Couldn't save your note. Try again.");
    } finally {
      setSavingNote(false);
    }
  }

  function finish() {
    setStage("done");
    if (sheet) advance.current = window.setTimeout(() => onClose?.(), 1200);
  }

  if (stage === "done") {
    return (
      <div role="status" aria-live="polite" className={cx("rise-in flex flex-col items-center text-center", sheet ? "pt-6 pb-3" : "py-2")}>
        <span className="grid size-12 place-items-center rounded-full bg-[var(--raised)] text-success">
          <DrawnCheck className="size-6" delay={0.05} />
        </span>
        <p className="mt-3 text-[17px] font-semibold tracking-[-0.02em]">Rated</p>
        {stars != null && <StarRow value={stars} size="size-4" />}
        <p className="mt-1.5 text-[14px] text-muted">{note.trim() ? "Your note is on the article" : "On your Read shelf"}</p>
        {!sheet && (
          <button type="button" className="mt-3 min-h-9 text-[13px] text-muted hover:text-fg" onClick={() => setStage("note")}>
            {note.trim() ? "Edit note" : "Add a note"}
          </button>
        )}
      </div>
    );
  }

  if (stage === "note") {
    const left = NOTE_MAX - note.length;
    return (
      <div className="rise-in">
        <div className={cx("relative flex items-center justify-center", sheet ? "-mt-[38px] h-[30px]" : "min-h-[44px]")}>
          <button
            type="button"
            onClick={() => setStage("stars")}
            aria-label="Back to stars"
            className="press absolute left-0 -ml-2 grid size-11 place-items-center rounded-full text-muted-strong hover:bg-surface"
          >
            <Icon name="back" className="size-[18px]" />
          </button>
          {!sheet && <h3 className="text-[15px] font-semibold tracking-[-0.02em]">{a.myNote ? "Edit note" : "Add a note"}</h3>}
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-surface p-3">
          <Cover src={a.cover} seed={a.publication.name} sizes="48px" className="size-12 rounded-[var(--radius-sm)]" />
          <div className="min-w-0 flex-1">
            <p className="clamp-2 text-[14px] leading-[1.35] font-medium">{a.title}</p>
            <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
              {stars != null && <StarRow value={stars} size="size-3" />}
              <span className="truncate">{a.publication.name}</span>
            </span>
          </div>
        </div>
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void saveNote();
          }}
        >
          <label htmlFor={`note-${a.id}`} className="sr-only">
            Public note on {a.title}
          </label>
          <textarea
            id={`note-${a.id}`}
            // biome-ignore lint/a11y/noAutofocus: the note stage opens only after the user taps a star; landing in the field is the expected next step.
            autoFocus
            value={note}
            maxLength={NOTE_MAX}
            rows={sheet ? 5 : 4}
            placeholder="What made it worth reading?"
            onChange={(e) => {
              setNote(e.currentTarget.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void saveNote();
            }}
            aria-describedby={`note-${a.id}-count`}
            className={cx("note-field", sheet ? "min-h-[132px]" : "min-h-[112px]")}
          />
          <div className="mt-2 flex items-center justify-between gap-3 text-[12px]">
            <span className="text-muted">Public, shown with your rating</span>
            <span id={`note-${a.id}-count`} className={cx("num", left <= 20 ? "text-fg" : "text-muted")} aria-live={left <= 20 ? "polite" : "off"}>
              {note.length}/{NOTE_MAX}
            </span>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-[13px] text-danger">
              {error}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button size={sheet ? "lg" : "md"} className="w-full" onClick={finish} disabled={savingNote}>
              Skip
            </Button>
            <Button
              type="submit"
              variant="primary"
              size={sheet ? "lg" : "md"}
              className="w-full"
              disabled={savingNote || note.trim() === (a.myNote ?? "")}
              aria-busy={savingNote}
            >
              {savingNote && <Spinner className="size-4" />}
              Save
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className={cx(stage === "stars" && stars !== a.myStars ? "" : "rise-in", sheet ? "pt-2 pb-1" : "")}>
      {sheet && (
        <div className="mx-auto mt-3 flex max-w-[340px] items-center gap-3">
          <Cover src={a.cover} seed={a.publication.name} sizes="48px" className="size-12 rounded-[var(--radius-sm)]" />
          <div className="min-w-0">
            <p className="clamp-2 text-[14px] leading-[1.35] font-medium">{a.title}</p>
            <p className="truncate text-[12.5px] text-muted">{a.publication.name}</p>
          </div>
        </div>
      )}
      {!sheet && <div className="text-[14px] font-medium">Your rating</div>}
      {sheet ? (
        <StarPicker value={stars} onChange={rate} size="size-10" className="mt-6 justify-center gap-1" />
      ) : (
        <div className="mt-2 flex items-center justify-between gap-3">
          <StarPicker value={stars} onChange={rate} size="size-7" className="-ml-2.5 gap-0" />
          {trailing}
        </div>
      )}
      <p className={cx("text-[14px]", sheet ? "mt-2 text-center" : "mt-1", stars ? "text-fg" : "text-muted")} aria-live="polite">
        {stars ? STAR_WORDS[stars] : "Tap a star to rate"}
      </p>
      {a.myStars != null && (
        <div className={cx("mt-3 flex gap-4 text-[13px]", sheet && "justify-center")}>
          <button type="button" className="min-h-[44px] text-muted hover:text-fg md:min-h-8" onClick={() => setStage("note")}>
            {a.myNote ? "Edit note" : "Add a note"}
          </button>
          <button
            type="button"
            className="min-h-[44px] text-muted hover:text-danger md:min-h-8"
            onClick={async () => {
              const prev = stars;
              setStars(null);
              try {
                await saveRating(a.id, null, null);
                notify("Rating removed");
                onClose?.();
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
  );
}
