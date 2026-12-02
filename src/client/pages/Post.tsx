import type { CSSProperties } from "react";
import { useCallback, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import type { PostDetail } from "../../shared/types";
import { useUi } from "../components/actions";
import { AuthorName, PrefetchLink } from "../components/posts";
import { RateFlow, SheetEntityTitle, type Stage } from "../components/rate-flow";
import { SAMPLE_DETAIL } from "../components/samples";
import { Seo } from "../components/Seo";
import { api, invalidate, useQuery } from "../lib/api";
import { longDate, relativeDate } from "../lib/format";
import { shareLink } from "../lib/share";
import { Cover } from "../ui/Cover";
import { EmptyAction } from "../ui/feedback";
import { Ticker } from "../ui/motion";
import { Avatar, Button, buttonClass, cx, Icon, Sep, StarRow } from "../ui/primitives";
import { Sheet, useIsMobile } from "../ui/Sheet";
import { MeasuredSkeleton } from "../ui/skeleton";
import { notify } from "../ui/Toaster";

/** Save: opens the collections sheet (Layout owns it). */
function SaveButton({ a, tabIndex }: { a: PostDetail; tabIndex?: number }) {
  const { openSave } = useUi();
  return (
    <Button size="action" className="min-w-0" tabIndex={tabIndex} onClick={() => openSave(a.id, a.title)}>
      Save
    </Button>
  );
}

function Distribution({ a }: { a: PostDetail }) {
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

/** Meta line: avatar author | date | ★ avg (n). Author truncates, date and rating never wrap. */
function Byline({ a }: { a: PostDetail }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-13 text-muted">
      <Avatar name={a.author.name} src={a.author.image} size={18} />
      <span className="flex min-w-0 items-center gap-1 whitespace-nowrap">
        <AuthorName a={a.author} className="min-w-0 truncate hover:text-fg" />
        <span className="shrink-0">
          <Sep className="ml-0" />
          {longDate(a.createdAt)}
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
 * Phones: small image, and beside it one text block (title, then the meta line) centered on
 * the image's height. Desktop: a short banner, then the title and the meta line.
 */
function PostHead({ a }: { a: PostDetail }) {
  // One LCP image per breakpoint: the hidden one stays lazy, so it is never fetched (R11).
  const mobile = useIsMobile();
  return (
    <>
      <Cover priority={!mobile} sizes="760px" src={a.image} seed={a.title} className="mb-6 aspect-3/1 w-full rounded-lg max-md:hidden" />
      <div className="flex items-center gap-3.5" data-testid="post-head">
        <Cover priority={mobile} sizes="76px" src={a.image} seed={a.title} className="size-76px shrink-0 rounded-r14 md:hidden" />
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

/** Rate | Save share the width; Share is a square icon. Never wraps at 390px. */
const ROW = "mt-5 grid grid-cols-action-row gap-2";

function PostSkeleton() {
  const a = SAMPLE_DETAIL;
  return (
    <MeasuredSkeleton label="Loading post">
      <div className="shell grid grid-cols-1 gap-12 pt-9 max-md:gap-0 max-md:pt-safe-12 md:grid-cols-aside-340">
        <article className="min-w-0">
          <PostHead a={a} />
          <div className={ROW}>
            <span className={buttonClass("primary", "action", "min-w-0")}>Rate</span>
            <span className={buttonClass("secondary", "action", "min-w-0")}>Save</span>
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

export function Post() {
  const { id } = useParams();
  const { data: a, loading, error } = useQuery<PostDetail>(`/posts/${id}`);
  const { requireSignIn } = useUi();
  const navigate = useNavigate();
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

  if (loading) return <PostSkeleton />;
  if (error || !a)
    return (
      <div className="shell pt-12">
        <Seo title="Post not found" index={false} />
        <EmptyAction
          title="Post not found"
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
        title={`${a.title} | ${a.author.name}`}
        description={a.excerpt || `${a.title}, by ${a.author.name}.`}
        path={`/p/${a.id}`}
        index={a.body.length >= 80 || a.ratingCount > 0}
      />
      <article className="min-w-0">
        <PostHead a={a} />
        <div ref={blockRef} className={ROW}>
          {rateButton()}
          <SaveButton a={a} />
          <Button variant="secondary" size="icon" aria-label="Share" onClick={() => shareLink(a.title, `/p/${a.id}`)}>
            <Icon name="share" className="size-4" />
          </Button>
        </div>

        {a.body && <p className="mt-6 max-w-620px text-16 leading-170 whitespace-pre-line text-muted-strong">{a.body}</p>}

        {a.isOwner && <OwnerTools id={a.id} onDeleted={() => navigate(a.author.handle ? `/u/${a.author.handle}` : "/", { replace: true })} />}

        <h2 className="mt-10 mb-1 text-18 font-medium tracking-n020">Notes</h2>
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
          <div className="grid grid-cols-2 gap-2">
            {rateButton(true)}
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

/** Author-only: Edit and a two-step Delete. */
function OwnerTools({ id, onDeleted }: { id: number; onDeleted: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-6 flex gap-2">
      <PrefetchLink to={`/p/${id}/edit`} data={`/posts/${id}`} className={buttonClass("secondary", "md")}>
        Edit
      </PrefetchLink>
      <Button
        variant={confirm ? "danger" : "secondary"}
        disabled={busy}
        onClick={async () => {
          if (!confirm) return setConfirm(true);
          setBusy(true);
          try {
            await api(`/posts/${id}`, { method: "DELETE" });
            invalidate("/");
            onDeleted();
          } catch {
            setBusy(false);
            notify("Couldn't delete the post");
          }
        }}
      >
        {confirm ? "Delete for good" : "Delete"}
      </Button>
    </div>
  );
}
