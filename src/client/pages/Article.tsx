import type { CSSProperties } from "react";
import { useCallback, useRef, useState } from "react";
import { Link, useParams } from "react-router";

import type { ArticleDetail } from "../../shared/types";
import { PubLink, PubMark } from "../components/articles";
import { RateFlow, SheetEntityTitle, type Stage } from "../components/rate-flow";
import { SAMPLE_DETAIL } from "../components/samples";
import { Seo } from "../components/Seo";
import { setSaved, useUi } from "../components/shelf";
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

/** Save for later: a bookmark toggle, independent of Read (rating marks Read; this stays as it was). */
function SaveButton({ a, tabIndex }: { a: ArticleDetail; tabIndex?: number }) {
  const { requireSignIn } = useUi();
  return (
    <Button
      size="action"
      className="min-w-0"
      aria-pressed={a.saved}
      tabIndex={tabIndex}
      onClick={async () => {
        if (!requireSignIn("Sign up to save articles for later")) return;
        try {
          await setSaved(a.id, !a.saved);
        } catch {
          notify("Couldn't update your shelf", "Your change was undone.");
        }
      }}
    >
      {a.saved ? (
        <>
          Saved <Icon name="check" className="size-4 shrink-0" />
        </>
      ) : (
        "Save for later"
      )}
    </Button>
  );
}

function Distribution({ a }: { a: ArticleDetail }) {
  const total = a.ratingCount || 1;
  return (
    <div className="num mt-3.5 grid grid-cols-histogram items-center gap-x-2.5 gap-y-1.5 text-12 text-muted">
      {[5, 4, 3, 2, 1].map((s) => {
        const pct = Math.round((a.distribution[s - 1] / total) * 100);
        return (
          <div key={s} className="contents">
            <span>{s}</span>
            <i className="relative h-1.5 overflow-hidden rounded-r3 bg-surface">
              <b
                // oxlint-disable-next-line stxcks/motion-rules -- histogram fill is a one-time data reveal, not UI feedback; reduced motion turns it off.
                className="absolute inset-y-0 left-0 rounded-r3 bg-fg transition-width duration-400 ease-out motion-reduce:transition-none w-(--pct)"
                style={{ "--pct": `${pct}%` } as CSSProperties}
              />
            </i>
            <Ticker value={pct} className="after:content-percent" />
          </div>
        );
      })}
    </div>
  );
}

/** Meta line: publication | date | ★ avg (n). Publication truncates, date and rating never wrap. */
function Byline({ a }: { a: ArticleDetail }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-13 text-muted">
      <PubMark p={a.publication} className="size-18px shrink-0 rounded-r5" />
      <span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
        <PubLink slug={a.publication.slug} className="min-w-0 truncate hover:text-fg">
          {a.publication.name}
        </PubLink>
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

/**
 * Phones: small cover, and beside it one text block (title, then the meta line) centered on
 * the cover's height. Desktop: a short banner, then the title and the meta line.
 */
function ArticleHead({ a }: { a: ArticleDetail }) {
  // One LCP image per breakpoint: the hidden cover stays lazy, so it is never fetched (R11).
  const mobile = useIsMobile();
  return (
    <>
      <Cover priority={!mobile} sizes="760px" src={a.cover} seed={a.publication.name} className="mb-6 aspect-3/1 w-full rounded-lg max-md:hidden" />
      <div className="flex items-center gap-3.5" data-testid="article-head">
        <Cover priority={mobile} sizes="76px" src={a.cover} seed={a.publication.name} className="size-76px shrink-0 rounded-r14 md:hidden" />
        <div className="min-w-0 flex-1">
          <h1 className="text-32 leading-115 font-semibold tracking-n040 text-balance max-md:line-clamp-3 max-md:text-20 max-md:leading-122 max-md:tracking-n030">
            {a.title}
          </h1>
          <div className="mt-1.5 md:mt-3">
            <Byline a={a} />
          </div>
        </div>
      </div>
    </>
  );
}

/** Community average for the ratings panel: "3.0 | 1 rating" or "No ratings yet". */
export function AvgInline({ a }: { a: { avg: number | null; ratingCount: number } }) {
  if (!a.ratingCount) return <span className="shrink-0 text-13 text-muted">No ratings yet</span>;
  return (
    <span className="num inline-flex shrink-0 items-baseline gap-1.5 text-13 text-muted">
      <b className="text-20 leading-none font-semibold tracking-n040 text-fg">
        <Ticker value={a.avg ?? 0} decimals={1} />
      </b>
      <Sep className="mx-0.5" />
      <Ticker value={a.ratingCount} /> {a.ratingCount === 1 ? "rating" : "ratings"}
    </span>
  );
}

/** Rate | Read | Save share the width; Share is a square icon. Never wraps at 390px. */
const ROW = "mt-5 grid grid-cols-tabbar gap-2";

function ArticleSkeleton() {
  const a = SAMPLE_DETAIL;
  return (
    <MeasuredSkeleton label="Loading article">
      <div className="shell grid grid-cols-1 gap-12 pt-9 max-md:gap-0 max-md:pt-safe-12 md:grid-cols-aside-340">
        <article className="min-w-0">
          <ArticleHead a={a} />
          <div className={ROW}>
            <span className={buttonClass("primary", "action", "min-w-0")}>Rate</span>
            <span className={buttonClass("secondary", "action", "min-w-0")}>Read</span>
            <span className={buttonClass("secondary", "action", "min-w-0")}>Save for later</span>
            <span className={buttonClass("secondary", "icon")} />
          </div>
        </article>
        <aside className="max-md:hidden">
          <div className="h-300px rounded-lg border border-line" />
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
  const [sheet, setSheet] = useState(false);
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
    setSheet(true);
  }
  const tab = (sticky?: boolean) => (sticky && blockVisible ? -1 : undefined);
  const readLink = (sticky?: boolean) => (
    <a
      href={a.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Read on Substack"
      className={buttonClass("secondary", "action", "min-w-0")}
      tabIndex={tab(sticky)}
    >
      Read <span aria-hidden="true">↗</span>
    </a>
  );
  const rateButton = (sticky?: boolean) => (
    <Button
      variant="primary"
      size="action"
      className="min-w-0"
      aria-label={a.myStars ? `Your rating: ${a.myStars} stars. Change` : "Rate"}
      tabIndex={tab(sticky)}
      onClick={openRate}
    >
      {a.myStars ? `★ ${a.myStars}` : "Rate"}
    </Button>
  );

  return (
    <div className="shell grid grid-cols-1 gap-12 pt-9 max-md:gap-0 max-md:pt-safe-12 max-md:pb-72px md:grid-cols-aside-340">
      <Seo
        title={`${a.title} | ${a.publication.name}`}
        description={a.subtitle || a.excerpt || `${a.title}, from ${a.publication.name}.`}
        path={`/a/${a.id}`}
        index={a.ratingCount > 0}
      />
      <article className="min-w-0">
        <ArticleHead a={a} />
        <div ref={blockRef} className={ROW}>
          {rateButton()}
          {readLink()}
          <SaveButton a={a} />
          <Button variant="secondary" size="icon" aria-label="Share" onClick={() => shareLink(a.title, `/a/${a.id}`)}>
            <Icon name="share" className="size-4" />
          </Button>
        </div>

        {a.excerpt && <p className="mt-6 max-w-620px text-16 leading-170 text-muted-strong">{a.excerpt}</p>}

        {a.friendRatings.length > 0 && (
          <section aria-labelledby="friend-ratings" className="mt-8">
            <h2 id="friend-ratings" className="text-16 font-medium tracking-n020">
              Rated by your friends
            </h2>
            <ul className="mt-2 flex flex-col">
              {a.friendRatings.map((r) => (
                <li key={`${r.user.handle ?? r.user.name}`} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <Avatar name={r.user.name} src={r.user.image} size={32} />
                  <span className="min-w-0 flex-1">
                    {r.user.handle ? (
                      <Link to={`/u/${r.user.handle}`} className="block truncate text-14 font-medium hover:underline">
                        {r.user.name}
                      </Link>
                    ) : (
                      <span className="block truncate text-14 font-medium">{r.user.name}</span>
                    )}
                    {r.note && <span className="clamp-2 block text-13_5 leading-145 text-muted-strong">“{r.note}”</span>}
                  </span>
                  <StarRow value={r.stars} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <h2 className="mt-10 mb-1 text-18 font-medium tracking-n020">Notes from readers</h2>
        {a.notes.length ? (
          a.notes.map((n) => (
            <div key={`${n.user.handle ?? n.user.name}-${n.createdAt}`} className="border-b border-line py-3.5 text-14 leading-150 last:border-b-0">
              <div className="mb-1.5 flex items-center gap-2 text-13">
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
          <p className="py-3.5 text-14 text-muted">No notes yet. Rate it and leave the first one.</p>
        )}
      </article>

      {!mobile && (
        <aside className="self-start md:sticky md:top-84px">
          <div className="rounded-lg border border-line p-5">
            <h2 className="mb-1 flex items-baseline justify-between text-16 font-medium tracking-n020">
              Ratings <AvgInline a={a} />
            </h2>
            {a.ratingCount > 0 ? <Distribution a={a} /> : <p className="mt-2 text-14 text-muted">Be the first to rate it.</p>}
          </div>
        </aside>
      )}

      {mobile && (
        <div
          className={cx(
            "fixed inset-x-0 bottom-above-tabbar z-30 border-t border-line bg-bg px-gutter py-2 transition-toast duration-200 ease-snap motion-reduce:transition-none",
            blockVisible ? "pointer-events-none translate-y-2 opacity-0" : "opacity-100",
          )}
          aria-hidden={blockVisible}
        >
          <div className="grid grid-cols-3 gap-2">
            {rateButton(true)}
            {readLink(true)}
            <SaveButton a={a} tabIndex={tab(true)} />
          </div>
        </div>
      )}

      <Sheet
        card
        open={sheet}
        onOpenChange={(o) => !o && setSheet(false)}
        label={`${stage === "note" ? "Note for" : "Rate"} ${a.title}`}
        title={<SheetEntityTitle prefix={stage === "note" ? "Note for" : "Rate"} a={a} />}
      >
        {sheet && <RateFlow key={a.id} a={a} onStage={setStage} onClose={() => setSheet(false)} />}
      </Sheet>
    </div>
  );
}
