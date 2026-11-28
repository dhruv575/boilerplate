import { motion } from "motion/react";
import { Seo } from "../components/Seo";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import type { ArticleDetail, ShelfStatus } from "../../shared/types";
import { Empty, PubMark } from "../components/articles";
import { saveRating, setShelf, useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { longDate, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Sheet, useIsMobile } from "../ui/Sheet";
import { DrawnCheck, EASE, type SaveState, SaveStatus, Spinner, Ticker } from "../ui/motion";
import { notify } from "../ui/Toaster";
import { Avatar, Button, Icon, StarRow, buttonClass } from "../ui/primitives";
import { RatingInput, Segmented } from "../ui/rating";
import { MeasuredSkeleton } from "../ui/skeleton";
import { TextInput } from "../ui/text-input";
import { SAMPLE_DETAIL } from "../components/samples";

const SHELF_OPTIONS: { value: ShelfStatus; label: React.ReactNode }[] = [
  { value: "want", label: "Want" },
  { value: "read", label: "Read" },
  { value: "shelved", label: "Shelved" },
];

function withCheck(value: ShelfStatus | null) {
  return SHELF_OPTIONS.map((o) => ({
    ...o,
    label:
      o.value === value ? (
        <>
          <Icon name="check" className="size-3.5" />
          {o.label}
        </>
      ) : (
        o.label
      ),
  }));
}

/**
 * Your rating + shelf + note, modeled on Cosign's cosign/connect flow
 * (docs/design/rating-interaction.md).
 *
 * Panel (desktop): every change saves immediately and optimistically. "Saving" with a
 * spinner, then "Saved" with a drawn check; a failure rolls back and says so.
 * Sheet (mobile): edit freely, Save keeps its label while busy, then the form is replaced
 * by a confirmation ("Rated", the stars, where it went) that closes itself after 1.2s.
 */
function YourRating({ a, onSaved, big = false }: { a: ArticleDetail; onSaved?: () => void; big?: boolean }) {
  const { requireSignIn } = useUi();
  const [stars, setStars] = useState<number | null>(a.myStars);
  const [note, setNote] = useState(a.myNote ?? "");
  const [status, setStatus] = useState<ShelfStatus | null>(a.myStatus);
  const [save, setSave] = useState<SaveState>("idle");
  const [done, setDone] = useState(false);
  const seq = useRef(0);

  /** Run a save optimistically; roll local state back if it fails. */
  async function commit(apply: () => void, rollback: () => void, run: () => Promise<unknown>, what: string) {
    apply();
    const mine = ++seq.current;
    setSave("saving");
    try {
      await run();
      if (mine === seq.current) setSave("saved");
    } catch {
      rollback();
      if (mine === seq.current) setSave("error");
      notify(`Couldn't save your ${what}`, "Your change was undone.");
    }
  }

  function rate(v: number | null) {
    if (!requireSignIn()) return;
    if (big) {
      setStars(v);
      if (v != null && (!status || status === "want")) setStatus("read");
      return;
    }
    const prev = { stars, status };
    void commit(
      () => {
        setStars(v);
        if (v != null && (!status || status === "want")) setStatus("read");
      },
      () => {
        setStars(prev.stars);
        setStatus(prev.status);
      },
      () => saveRating(a.id, v, note || null),
      "rating",
    );
  }
  function shelve(v: ShelfStatus | null) {
    if (!requireSignIn()) return;
    if (big) return setStatus(v);
    const prev = status;
    void commit(() => setStatus(v), () => setStatus(prev), () => setShelf(a.id, v), "shelf");
  }
  function saveNote() {
    if (big || stars == null || (note || null) === a.myNote) return;
    const prev = a.myNote ?? "";
    void commit(() => {}, () => setNote(prev), () => saveRating(a.id, stars, note || null), "note");
  }
  async function saveAll() {
    if (!requireSignIn() || save === "saving") return;
    setSave("saving");
    try {
      // Rating first (it may move Want → Read), then the shelf you picked wins.
      if (stars !== a.myStars || (note || null) !== a.myNote) await saveRating(a.id, stars, note || null);
      await setShelf(a.id, status);
      setSave("saved");
      setDone(true);
      setTimeout(() => onSaved?.(), 1200);
    } catch {
      setSave("error");
      notify("Couldn't save", "Nothing was changed. Try again.");
    }
  }

  if (big && done) {
    return (
      <motion.div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center pt-5 pb-2 text-center"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: EASE }}
      >
        <span className="grid size-12 place-items-center rounded-full bg-[var(--raised)] text-success">
          <DrawnCheck className="size-6" delay={0.05} />
        </span>
        <p className="mt-3 text-[17px] font-semibold tracking-[-0.02em]">{stars ? "Rated" : "Saved"}</p>
        {stars != null && <StarRow value={stars} size="size-4" />}
        <p className="mt-1.5 text-[14px] text-muted">
          {status ? `On your ${status === "want" ? "Want to read" : status === "read" ? "Read" : "Shelved"} shelf` : "Removed from your shelves"}
        </p>
      </motion.div>
    );
  }

  return (
    <div>
      {!big && (
        <div className="flex items-center justify-between">
          <div className="text-[14px] font-medium">Your rating</div>
          <SaveStatus state={save} />
        </div>
      )}
      <RatingInput
        value={stars}
        onChange={rate}
        size={big ? "size-9" : "size-7"}
        gap={big ? "gap-2.5" : "gap-1.5"}
        className={big ? "my-5 justify-center" : "mt-3"}
      />
      <Segmented label="Shelf" value={status} onChange={shelve} options={withCheck(status)} className={big ? "!bg-bg" : "mt-3.5"} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (big) return void saveAll();
          if (!requireSignIn()) return;
          if (stars == null) return notify("Rate it first", "Notes sit with your rating.");
          saveNote();
        }}
      >
        <TextInput
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
          placeholder="Add a note…"
          aria-label="Note"
          maxLength={280}
          className="mt-3.5"
          onBlur={saveNote}
        />
        {big && (
          <Button type="submit" variant="primary" size="lg" className="mt-4 w-full" aria-busy={save === "saving"} disabled={save === "saving"}>
            {save === "saving" && <Spinner className="size-4" />}
            Save
          </Button>
        )}
      </form>
    </div>
  );
}

function Distribution({ a }: { a: ArticleDetail }) {
  const total = a.ratingCount || 1;
  return (
    <div className="num mt-3.5 grid grid-cols-[14px_1fr_30px] items-center gap-x-2.5 gap-y-1.5 text-[12px] text-muted">
      {[5, 4, 3, 2, 1].map((s) => {
        const pct = Math.round((a.distribution[s - 1] / total) * 100);
        return (
          <div key={s} className="contents">
            <span>{s}</span>
            <i className="relative h-1.5 overflow-hidden rounded-[3px] bg-surface">
              <b
                className="absolute inset-y-0 left-0 rounded-[3px] bg-fg transition-[width] duration-[400ms] ease-out motion-reduce:transition-none"
                style={{ width: `${pct}%` }}
              />
            </i>
            <Ticker value={pct} className="after:content-['%']" />
          </div>
        );
      })}
    </div>
  );
}

/** Cover, byline, title, excerpt. Shared by the page and its measured skeleton. */
function ArticleHead({ a }: { a: ArticleDetail }) {
  return (
    <>
      <Cover priority sizes="(max-width: 767px) calc(100vw - 40px), 760px" src={a.cover} seed={a.publication.name} className="aspect-[2/1] w-full rounded-[var(--radius-lg)] max-md:aspect-[16/10] max-md:rounded-[14px]" />
      {/* One line: publication and author truncate, the date never wraps onto its own line. */}
      <div className="mt-[22px] mb-2.5 flex min-w-0 items-center gap-2 text-[13px] text-muted">
        <PubMark p={a.publication} className="size-[22px] shrink-0 rounded-[var(--radius-sm)]" />
        <span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
          <Link to={`/p/${a.publication.slug}`} className="min-w-0 truncate hover:text-fg">
            {a.publication.name}
          </Link>
          {a.author && <span className="min-w-0 truncate max-md:hidden">· {a.author}</span>}
          <span className="shrink-0">· {longDate(a.publishedAt)}</span>
        </span>
      </div>
      <h1 className="text-[32px] leading-[1.15] font-semibold tracking-[-0.04em] text-balance max-md:text-[26px]">{a.title}</h1>
      {a.excerpt && <p className="mt-4 max-w-[620px] text-[16px] leading-[1.7] text-muted-strong">{a.excerpt}</p>}
    </>
  );
}

function ArticleSkeleton() {
  const a = SAMPLE_DETAIL;
  return (
    <MeasuredSkeleton label="Loading article">
      <div className="shell grid gap-14 pt-9 max-md:gap-8 max-md:pt-[max(12px,env(safe-area-inset-top))] md:grid-cols-[1fr_320px]">
        <article>
          <ArticleHead a={a} />
          <div className="mt-6 flex flex-wrap gap-2.5 max-md:grid max-md:grid-cols-2 max-md:[&>*:first-child]:col-span-2">
            <span className={buttonClass("primary", "md", "max-md:h-11")}>Read on Substack ↗</span>
            <span className={buttonClass("secondary", "md", "h-11 md:hidden")}>Rate</span>
            <span className={buttonClass("secondary", "md", "max-md:h-11")}>Share</span>
          </div>
        </article>
        <aside className="max-md:hidden">
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            <div className="text-[14px] font-medium">Your rating</div>
            <RatingInput value={null} onChange={() => {}} className="mt-3" />
            <Segmented label="Shelf" value={null} onChange={() => {}} options={withCheck(null)} className="mt-3.5" />
          </div>
          <div className="mt-4 h-[214px] rounded-[var(--radius-lg)] border border-line" />
        </aside>
      </div>
    </MeasuredSkeleton>
  );
}

export function Article() {
  const { id } = useParams();
  const { data: a, loading, error } = useQuery<ArticleDetail>(`/articles/${id}`);
  const { user } = useSession();
  const { requireSignIn } = useUi();
  const mobile = useIsMobile();
  const [sheet, setSheet] = useState(false);

  if (loading) return <ArticleSkeleton />;
  if (error || !a)
    return (
      <div className="shell pt-12">
        <Seo title="Article not found" index={false} />
        <Empty title="Article not found">
          <Link to="/" className="text-accent">
            Back to Discover
          </Link>
        </Empty>
      </div>
    );

  return (
    <div className="shell grid gap-14 pt-9 max-md:gap-8 max-md:pt-[max(12px,env(safe-area-inset-top))] md:grid-cols-[1fr_320px]">
      {a && <Seo title={`${a.title} · ${a.publication.name}`} description={a.subtitle || a.excerpt || `${a.title}, from ${a.publication.name}.`} path={`/a/${a.id}`} index={a.ratingCount > 0} />}
      <article>
        <ArticleHead a={a} />
        <div className="mt-6 flex flex-wrap gap-2.5 max-md:grid max-md:grid-cols-2 max-md:[&>*:first-child]:col-span-2">
          <a href={a.url} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "max-md:h-11")}>
            Read on Substack <span aria-hidden="true">↗</span>
          </a>
          {mobile && (
            <Button
              className="h-11"
              onClick={() => {
                if (requireSignIn()) setSheet(true);
              }}
            >
              {a.myStars ? `Your rating · ${a.myStars}★` : "Rate"}
            </Button>
          )}
          <Button
            className="max-md:h-11"
            onClick={async () => {
              const url = `${location.origin}/a/${a.id}`;
              if (navigator.share) await navigator.share({ title: a.title, url }).catch(() => {});
              else {
                await navigator.clipboard.writeText(url);
                notify("Link copied");
              }
            }}
          >
            Share
          </Button>
        </div>

        {mobile && (
          <div className="mt-8 flex items-baseline gap-2">
            <span className="num text-[28px] font-semibold tracking-[-0.04em]"><Ticker value={a.avg} decimals={1} /></span>
            <span className="num text-[13px] text-muted">
              {a.ratingCount ? <>from <Ticker value={a.ratingCount} /> ratings</> : "No ratings yet"}
            </span>
          </div>
        )}

        <h2 className="mt-11 mb-1 text-[18px] font-medium tracking-[-0.02em]">Notes from readers</h2>
        {a.notes.length ? (
          a.notes.map((n) => (
            <div key={`${n.user.handle ?? n.user.name}-${n.createdAt}`} className="border-b border-line py-3.5 text-[14px] leading-[1.5] last:border-b-0">
              <div className="mb-1.5 flex items-center gap-2 text-[13px]">
                <Avatar name={n.user.name} src={n.user.image} size={22} />
                {n.user.handle ? (
                  <Link to={`/u/${n.user.handle}`} className="font-medium hover:underline">
                    {n.user.name}
                  </Link>
                ) : (
                  <b className="font-medium">{n.user.name}</b>
                )}
                <StarRow value={n.stars} />
                <span className="text-muted">· {relativeDate(n.createdAt)}</span>
              </div>
              {n.note}
            </div>
          ))
        ) : (
          <p className="py-3.5 text-[14px] text-muted">No notes yet. Rate it and leave the first one.</p>
        )}
      </article>

      {!mobile && (
        <aside>
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            {user ? (
              <YourRating key={a.id} a={a} />
            ) : (
              <>
                <div className="text-[14px] font-medium">Your rating</div>
                <RatingInput value={null} onChange={() => requireSignIn()} className="mt-3" />
                <p className="mt-3 text-[13px] text-muted">Sign in to rate, shelve and add a note.</p>
              </>
            )}
          </div>
          <div className="mt-4 rounded-[var(--radius-lg)] border border-line p-5">
            <div className="flex items-baseline gap-2">
              <span className="num text-[34px] font-semibold tracking-[-0.04em]"><Ticker value={a.avg} decimals={1} /></span>
              <span className="num text-[13px] text-muted">
                {a.ratingCount ? <>from <Ticker value={a.ratingCount} /> ratings</> : "No ratings yet"}
              </span>
            </div>
            <Distribution a={a} />
          </div>
        </aside>
      )}

      {mobile && (
        <Sheet open={sheet} onOpenChange={setSheet} title="Rate this article">
          <YourRating key={a.id} a={a} big onSaved={() => setSheet(false)} />
        </Sheet>
      )}
    </div>
  );
}
