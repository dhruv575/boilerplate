import { useCallback, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import type { ArticleDetail } from "../../shared/types";
import { PubMark } from "../components/articles";
import { RateFlow, type Stage } from "../components/rate-flow";
import { Seo } from "../components/Seo";
import { SAMPLE_DETAIL } from "../components/samples";
import { setShelf, useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { longDate, relativeDate } from "../lib/format";
import { shareLink } from "../lib/share";
import { Cover } from "../ui/Cover";
import { EmptyAction } from "../ui/feedback";
import { Ticker } from "../ui/motion";
import { Avatar, Button, buttonClass, cx, Icon, Sep, StarRow } from "../ui/primitives";
import { Sheet, useIsMobile } from "../ui/Sheet";
import { MeasuredSkeleton } from "../ui/skeleton";
import { notify } from "../ui/Toaster";

/** One tap to save for later; shows where it is once shelved. Short label on phones so the row never wraps. */
function SaveButton({ a, tabIndex }: { a: ArticleDetail; tabIndex?: number }) {
  const { requireSignIn } = useUi();
  const status = a.myStatus;
  return (
    <Button
      className="h-11 min-w-0 px-1.5 whitespace-nowrap max-md:text-[13.5px]"
      aria-pressed={status === "want"}
      tabIndex={tabIndex}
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
      {status ? <Icon name="check" className="size-4 shrink-0" /> : null}
      {status === "read" ? "Read" : status === "shelved" ? "Shelved" : status === "want" ? "Saved" : "Save for later"}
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

/** Byline: publication and author truncate, the date never wraps onto its own line. */
function Byline({ a }: { a: ArticleDetail }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13px] text-muted">
      <PubMark p={a.publication} className="size-[22px] shrink-0 rounded-[var(--radius-sm)]" />
      <span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
        <Link to={`/p/${a.publication.slug}`} className="min-w-0 truncate hover:text-fg">
          {a.publication.name}
        </Link>
        {a.author && (
          <span className="min-w-0 truncate max-md:hidden">
            <Sep className="ml-0" />
            {a.author}
          </span>
        )}
        <span className="shrink-0">
          <Sep className="ml-0" />
          {longDate(a.publishedAt)}
        </span>
        {a.ratingCount > 0 && (
          <span className="num shrink-0" data-testid="avg">
            <Sep className="ml-0" />
            <span className="text-fg">
              ★ <Ticker value={a.avg ?? 0} decimals={1} />
            </span>{" "}
            (<Ticker value={a.ratingCount} />)
          </span>
        )}
      </span>
    </div>
  );
}

/** Compact header: small cover beside the title on phones, a short banner on desktop. */
function ArticleHead({ a }: { a: ArticleDetail }) {
  return (
    <>
      <Cover priority sizes="760px" src={a.cover} seed={a.publication.name} className="mb-6 aspect-[3/1] w-full rounded-[var(--radius-lg)] max-md:hidden" />
      <div className="flex items-start gap-3.5">
        <Cover priority sizes="76px" src={a.cover} seed={a.publication.name} className="size-[76px] shrink-0 rounded-[14px] md:hidden" />
        <h1 className="text-[32px] leading-[1.15] font-semibold tracking-[-0.04em] text-balance max-md:text-[22px] max-md:leading-[1.2] max-md:tracking-[-0.03em]">
          {a.title}
        </h1>
      </div>
      <div className="mt-3">
        <Byline a={a} />
      </div>
    </>
  );
}

/** Community average for the ratings panel: "3.0 | 1 rating" or "No ratings yet". */
export function AvgInline({ a }: { a: { avg: number | null; ratingCount: number } }) {
  if (!a.ratingCount) return <span className="shrink-0 text-[13px] text-muted">No ratings yet</span>;
  return (
    <span className="num inline-flex shrink-0 items-baseline gap-1.5 text-[13px] text-muted">
      <b className="text-[20px] leading-none font-semibold tracking-[-0.04em] text-fg">
        <Ticker value={a.avg ?? 0} decimals={1} />
      </b>
      <Sep className="mx-0.5" />
      <Ticker value={a.ratingCount} /> {a.ratingCount === 1 ? "rating" : "ratings"}
    </span>
  );
}

/** Read | Rate | Save share the width; Share is a square icon. Never wraps at 390px. */
const ROW = "mt-5 grid grid-cols-[1fr_1fr_1fr_44px] gap-2";

function ArticleSkeleton() {
  const a = SAMPLE_DETAIL;
  return (
    <MeasuredSkeleton label="Loading article">
      <div className="shell grid gap-12 pt-9 max-md:gap-0 max-md:pt-[max(12px,env(safe-area-inset-top))] md:grid-cols-[1fr_340px]">
        <article>
          <ArticleHead a={a} />
          <div className={ROW}>
            <span className={buttonClass("secondary", "md", "h-11")}>Read</span>
            <span className={buttonClass("primary", "md", "h-11")}>Rate</span>
            <span className={buttonClass("secondary", "md", "h-11")}>Save for later</span>
            <span className={buttonClass("secondary", "md", "size-11 px-0")} />
          </div>
        </article>
        <aside className="max-md:hidden">
          <div className="h-[300px] rounded-[var(--radius-lg)] border border-line" />
        </aside>
      </div>
    </MeasuredSkeleton>
  );
}

export function Article() {
  const { id } = useParams();
  const { data: a, loading, error } = useQuery<ArticleDetail>(`/articles/${id}`);
  const { requireSignIn } = useUi();
  const mobile = useIsMobile();
  const [sheet, setSheet] = useState<{ initial?: number } | null>(null);
  const [stage, setStage] = useState<Stage>("stars");
  const [blockVisible, setBlockVisible] = useState(true);
  const io = useRef<IntersectionObserver | null>(null);
  // Callback ref: observe the action row (external system); the sticky bar shows once it scrolls away.
  const blockRef = useCallback((el: HTMLElement | null) => {
    io.current?.disconnect();
    if (!el) return;
    io.current = new IntersectionObserver(([e]) => setBlockVisible(e.isIntersecting));
    io.current.observe(el);
  }, []);

  if (loading) return <ArticleSkeleton />;
  if (error || !a)
    return (
      <div className="shell pt-12">
        <Seo title="Article not found" index={false} />
        <EmptyAction
          title="Article not found"
          action={
            <Link to="/" className={buttonClass("primary", "md")}>
              Back to Discover
            </Link>
          }
        />
      </div>
    );

  function openRate() {
    if (!requireSignIn("Sign up to rate this")) return;
    setStage("stars");
    setSheet({});
  }
  const tab = (sticky?: boolean) => (sticky && blockVisible ? -1 : undefined);
  const readLink = (sticky?: boolean) => (
    <a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Read on Substack"
      className={buttonClass("secondary", "md", "h-11 min-w-0 px-2 whitespace-nowrap")}
      tabIndex={tab(sticky)}
    >
      Read <span aria-hidden="true">↗</span>
    </a>
  );
  const rateButton = (sticky?: boolean) => (
    <Button
      variant="primary"
      className="h-11 min-w-0 px-2 whitespace-nowrap"
      aria-label={a.myStars ? `Your rating: ${a.myStars} stars. Change` : "Rate"}
      tabIndex={tab(sticky)}
      onClick={openRate}
    >
      {a.myStars ? `★ ${a.myStars}` : "Rate"}
    </Button>
  );

  return (
    <div className="shell grid gap-12 pt-9 max-md:gap-0 max-md:pt-[max(12px,env(safe-area-inset-top))] max-md:pb-[72px] md:grid-cols-[1fr_340px]">
      <Seo
        title={`${a.title} | ${a.publication.name}`}
        description={a.subtitle || a.excerpt || `${a.title}, from ${a.publication.name}.`}
        path={`/a/${a.id}`}
        index={a.ratingCount > 0}
      />
      <article className="min-w-0">
        <ArticleHead a={a} />
        <div ref={blockRef} className={ROW}>
          {readLink()}
          {rateButton()}
          <SaveButton a={a} />
          <Button variant="secondary" className="h-11! w-11 px-0" aria-label="Share" onClick={() => shareLink(a.title, `/a/${a.id}`)}>
            <Icon name="share" className="size-4" />
          </Button>
        </div>

        {a.excerpt && <p className="mt-6 max-w-[620px] text-[16px] leading-[1.7] text-muted-strong">{a.excerpt}</p>}

        {a.friendRatings.length > 0 && (
          <section aria-labelledby="friend-ratings" className="mt-8">
            <h2 id="friend-ratings" className="text-[16px] font-medium tracking-[-0.02em]">
              Rated by your friends
            </h2>
            <ul className="mt-2 flex flex-col">
              {a.friendRatings.map((r) => (
                <li key={`${r.user.handle ?? r.user.name}`} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <Avatar name={r.user.name} src={r.user.image} size={32} />
                  <span className="min-w-0 flex-1">
                    {r.user.handle ? (
                      <Link to={`/u/${r.user.handle}`} className="block truncate text-[14px] font-medium hover:underline">
                        {r.user.name}
                      </Link>
                    ) : (
                      <span className="block truncate text-[14px] font-medium">{r.user.name}</span>
                    )}
                    {r.note && <span className="clamp-2 block text-[13.5px] leading-[1.45] text-muted-strong">“{r.note}”</span>}
                  </span>
                  <StarRow value={r.stars} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <h2 className="mt-10 mb-1 text-[18px] font-medium tracking-[-0.02em]">Notes from readers</h2>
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
                <span className="text-muted">
                  <Sep className="ml-0" />
                  {relativeDate(n.createdAt)}
                </span>
              </div>
              {n.note}
            </div>
          ))
        ) : (
          <p className="py-3.5 text-[14px] text-muted">No notes yet. Rate it and leave the first one.</p>
        )}
      </article>

      {!mobile && (
        <aside className="self-start md:sticky md:top-[84px]">
          <div className="rounded-[var(--radius-lg)] border border-line p-5">
            <h2 className="mb-1 flex items-baseline justify-between text-[16px] font-medium tracking-[-0.02em]">
              Ratings <AvgInline a={a} />
            </h2>
            {a.ratingCount > 0 ? <Distribution a={a} /> : <p className="mt-2 text-[14px] text-muted">Be the first to rate it.</p>}
          </div>
        </aside>
      )}

      {mobile && (
        <div
          className={cx(
            "fixed inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] z-30 border-t border-line bg-bg px-[var(--gutter)] py-2 transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
            blockVisible ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100",
          )}
          aria-hidden={blockVisible}
        >
          <div className="grid grid-cols-3 gap-2">
            {readLink(true)}
            {rateButton(true)}
            <SaveButton a={a} tabIndex={tab(true)} />
          </div>
        </div>
      )}

      <Sheet
        open={!!sheet}
        onOpenChange={(o) => !o && setSheet(null)}
        title={stage === "note" ? (a.myNote ? "Edit note" : "Add a note") : stage === "done" ? "" : "Rate this article"}
      >
        {sheet && (
          <RateFlow
            key={`${a.id}-${sheet.initial ?? 0}`}
            a={a}
            variant="sheet"
            initialStars={sheet.initial}
            onStage={setStage}
            onClose={() => setSheet(null)}
          />
        )}
      </Sheet>
    </div>
  );
}
