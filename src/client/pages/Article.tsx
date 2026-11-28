import { Seo } from "../components/Seo";
import { useState } from "react";
import { Link, useParams } from "react-router";
import type { ArticleDetail, ShelfStatus } from "../../shared/types";
import { Empty, PubMark } from "../components/articles";
import { setShelf, useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { longDate, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Sheet, useIsMobile } from "../ui/Sheet";
import { Ticker } from "../ui/motion";
import { notify } from "../ui/Toaster";
import { Avatar, Button, Icon, StarRow, buttonClass } from "../ui/primitives";
import { Segmented } from "../ui/rating";
import { StarPicker } from "../ui/stars";
import { RateFlow, type Stage } from "../components/rate-flow";
import { ShareIcon } from "../components/profile";
import { shareLink } from "../lib/share";
import { MeasuredSkeleton } from "../ui/skeleton";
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
 * Shelf, secondary to rating: rating already files an article under Read. Saves
 * optimistically and rolls back on failure.
 */
function ShelfControl({ a }: { a: ArticleDetail }) {
  const { requireSignIn } = useUi();
  const [busy, setBusy] = useState(false);
  async function set(v: ShelfStatus | null) {
    if (!requireSignIn("Sign up to keep a shelf") || busy) return;
    setBusy(true);
    try {
      await setShelf(a.id, v);
    } catch {
      notify("Couldn't update your shelf", "Your change was undone.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="mb-2 text-[13px] text-muted">Shelf</div>
      <Segmented label="Shelf" value={a.myStatus} onChange={set} options={withCheck(a.myStatus)} />
    </div>
  );
}

/** Mobile: one tap to save for later; shows where it is once shelved. */
function WantButton({ a }: { a: ArticleDetail }) {
  const { requireSignIn } = useUi();
  const status = a.myStatus;
  return (
    <Button
      className="h-11"
      aria-pressed={status === "want"}
      onClick={async () => {
        if (!requireSignIn("Sign up to save articles for later")) return;
        if (status === "read" || status === "shelved") return;
        try {
          await setShelf(a.id, status === "want" ? null : "want");
        } catch {
          notify("Couldn't update your shelf", "Your change was undone.");
        }
      }}
    >
      {status ? <Icon name="check" className="size-4" /> : null}
      {status === "read" ? "Read" : status === "shelved" ? "Shelved" : "Want to read"}
    </Button>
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
            <span className={buttonClass("secondary", "md", "h-11 md:hidden")}>Want to read</span>
            <span className={buttonClass("secondary", "md", "max-md:hidden")}>Share</span>
          </div>
        </article>
        <aside className="max-md:hidden">
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            <div className="text-[14px] font-medium">Your rating</div>
            <StarPicker value={null} onChange={() => {}} size="size-7" className="mt-2 -ml-2.5" />
            <p className="mt-1 text-[14px]">Tap a star to rate</p>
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
  const [stage, setStage] = useState<Stage>("stars");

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
            <>
              <Button
                className="h-11"
                onClick={() => {
                  if (requireSignIn("Sign up to rate this")) setSheet(true);
                }}
              >
                {a.myStars ? (
                  <>
                    <StarRow value={a.myStars} size="size-3.5" />
                    <span className="sr-only">Your rating: {a.myStars} stars. Change</span>
                  </>
                ) : (
                  "Rate"
                )}
              </Button>
              <WantButton a={a} />
            </>
          )}
          <Button className="max-md:col-span-2 max-md:h-11" variant={mobile ? "ghost" : "secondary"} onClick={() => shareLink(a.title, `/a/${a.id}`)}>
            <ShareIcon /> Share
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
            <RateFlow key={`${a.id}-${user?.id ?? "anon"}`} a={a} variant="panel" />
            <div className="mt-5 border-t border-line pt-4">
              <ShelfControl a={a} />
            </div>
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
        <Sheet open={sheet} onOpenChange={(o) => (setSheet(o), o && setStage("stars"))} title={stage === "note" ? (a.myNote ? "Edit note" : "Add a note") : stage === "done" ? "" : "Rate this article"}>
          {sheet && <RateFlow key={a.id} a={a} variant="sheet" onStage={setStage} onClose={() => setSheet(false)} />}
        </Sheet>
      )}
    </div>
  );
}
