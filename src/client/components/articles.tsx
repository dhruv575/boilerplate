import { useState } from "react";
import { Link, type LinkProps } from "react-router";
import type { ArticleCard as Card, PublicationSummary, RatedCard } from "../../shared/types";
import { prefetch } from "../lib/api";
import { compact, isNew, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { DrawnCheck, Spinner } from "../ui/feedback";
import { AvgStars, buttonClass, cx, Icon, Sep, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { notify } from "../ui/Toaster";
import { SAMPLE_ARTICLE, SAMPLE_PUB, SAMPLE_RATED, samples } from "./samples";
import { setShelf, useUi } from "./shelf";

/** Route chunks, preloaded alongside data on intent. */
export const preloadRoute = {
  article: () => import("../pages/Article").catch(() => undefined), // warm-up only; navigation handles failures
  publication: () => import("../pages/Publication").catch(() => undefined),
};

/**
 * A real link that warms the destination's data (and its route chunk) on hover, focus
 * or touch, so the click renders from cache.
 */
export function PrefetchLink({ data, chunk, ...props }: LinkProps & { data: string; chunk?: () => Promise<unknown> }) {
  const warm = () => {
    prefetch(data);
    void chunk?.();
  };
  return <Link {...props} onMouseEnter={warm} onFocus={warm} onTouchStart={warm} />;
}

export const ArticleLink = ({ a, ...props }: Omit<LinkProps, "to"> & { a: Card }) => (
  <PrefetchLink to={`/a/${a.id}`} data={`/articles/${a.id}`} chunk={preloadRoute.article} {...props} />
);
export const PubLink = ({ slug, ...props }: Omit<LinkProps, "to"> & { slug: string }) => (
  <PrefetchLink to={`/p/${slug}`} data={`/publications/${slug}`} chunk={preloadRoute.publication} {...props} />
);

/** Rail card: cover, title, publication | ★ avg */
export function ArticleTile({ a }: { a: Card }) {
  return (
    <ArticleLink a={a} className="group block min-w-0">
      <Cover sizes="(max-width: 767px) 150px, 210px" src={a.cover} seed={a.publication.name} className="aspect-[3/2] w-full rounded-[var(--radius)]" />
      <span className="clamp-2 mt-2.5 block text-[14.5px] leading-[1.35] font-medium tracking-[-0.01em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-2">
        {a.title}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
        <span className="truncate">{a.publication.name}</span>
        {a.avg != null && (
          <>
            <Sep />
            <AvgStars avg={a.avg} />
          </>
        )}
      </span>
    </ArticleLink>
  );
}

/**
 * Row action, modeled on Cosign's connect button: label stays put while busy (spinner
 * swaps in for the icon), the state flips optimistically, a check draws itself on
 * success, and a failure restores the cache snapshot with a toast.
 */
function ShelfAction({ a }: { a: Card }) {
  const { requireSignIn } = useUi();
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const read = a.myStatus === "read";
  const on = a.myStatus === "want" || read;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-busy={busy}
      className={cx(
        "press inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-[var(--radius)] border px-3 text-[13px] font-medium whitespace-nowrap",
        on ? "border-transparent bg-surface text-fg" : "border-line-strong text-fg hover:bg-surface-subtle",
      )}
      onClick={async (e) => {
        e.preventDefault();
        if (busy || read || !requireSignIn("Sign up to save articles for later")) return; // Read is set by rating, on the article page.
        const next = on ? null : "want";
        setBusy(true);
        setJustSaved(false);
        try {
          await setShelf(a.id, next);
          if (next) setJustSaved(true);
        } catch {
          notify("Couldn't update your shelf", "Your change was undone.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Spinner /> : on ? justSaved ? <DrawnCheck /> : <Icon name="check" className="size-3.5" /> : null}
      {read ? "Read" : on ? "Saved" : "Save for later"}
    </button>
  );
}

/** List row: cover thumb, title, excerpt, New | publication | date | ★, and a shelf action. */
/** Wrap each search term match in <mark>. Case-insensitive, whole query words. */
export function Highlight({ text, q }: { text: string; q?: string }) {
  const terms = (q ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  if (!terms.length) return <>{text}</>;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: split() parts are positional and the list is rebuilt per render, never reordered.
          <mark key={i} className="rounded-[2px] bg-[var(--mark)] text-fg">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function ArticleRow({ a, action = true, compactRow = false, highlight }: { a: Card; action?: boolean; compactRow?: boolean; highlight?: string }) {
  const fresh = isNew(a.publishedAt);
  return (
    <div className="flex items-start gap-3.5 border-b border-line py-3.5 last:border-b-0">
      <ArticleLink a={a} className="shrink-0" tabIndex={-1} aria-hidden="true">
        <Cover
          sizes="84px"
          src={a.cover}
          seed={a.publication.name}
          className={compactRow ? "size-16 rounded-[var(--radius-sm)]" : "h-14 w-[84px] rounded-[var(--radius-sm)] max-md:size-16"}
        />
      </ArticleLink>
      <div className="min-w-0 flex-1">
        <ArticleLink
          a={a}
          className="block text-[15px] leading-[1.35] font-medium tracking-[-0.01em] hover:underline hover:decoration-line-strong hover:underline-offset-2"
        >
          <Highlight text={a.title} q={highlight} />
        </ArticleLink>
        {!compactRow && a.excerpt && <p className="clamp-1 mt-[3px] text-[13.5px] leading-[1.45] text-muted max-md:hidden">{a.excerpt}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
          {fresh && (
            <>
              <span className="font-medium text-new">New</span>
              <Sep />
            </>
          )}
          <PubLink slug={a.publication.slug} className="hover:text-fg">
            <Highlight text={a.publication.name} q={highlight} />
          </PubLink>
          <Sep />
          <span>{relativeDate(a.publishedAt)}</span>
          {a.avg != null && (
            <>
              <Sep />
              <AvgStars avg={a.avg} />
            </>
          )}
          {a.myStars != null && <span className="sr-only">You rated {a.myStars}</span>}
        </div>
      </div>
      {action && (
        <div className="max-md:hidden">
          <ShelfAction a={a} />
        </div>
      )}
    </div>
  );
}

/** One reader's rating of an article: the ArticleRow, then their stars and note. Profiles and /u/:handle/ratings. */
export function RatedRow({ a }: { a: RatedCard }) {
  return (
    <div className="border-b border-line last:border-b-0 [&>div]:border-b-0">
      <ArticleRow a={a} action={false} />
      <div className="-mt-2.5 flex flex-col gap-1 pb-3.5 pl-[98px] max-md:pl-[78px]">
        <StarRow value={a.theirStars} size="size-3.5" />
        {a.theirNote && <p className="text-[14px] leading-[1.5] text-muted-strong">“{a.theirNote}”</p>}
      </div>
    </div>
  );
}

export function RatedRowSkeleton({ count = 3, label = "Loading ratings", announce }: { count?: number; label?: string; announce?: boolean }) {
  return (
    <MeasuredSkeleton label={label} announce={announce}>
      {samples(SAMPLE_RATED, count).map((a) => (
        <RatedRow key={a.id} a={a} />
      ))}
    </MeasuredSkeleton>
  );
}

/** Loading rows: the real ArticleRow, measured by Skullet over inert samples. */
export function ArticleRowSkeleton({
  count = 4,
  compactRow,
  label = "Loading articles",
  announce,
}: {
  count?: number;
  compactRow?: boolean;
  label?: string;
  announce?: boolean;
}) {
  return (
    <MeasuredSkeleton label={label} announce={announce}>
      {samples(SAMPLE_ARTICLE, count).map((a) => (
        <ArticleRow key={a.id} a={a} compactRow={compactRow} />
      ))}
    </MeasuredSkeleton>
  );
}

export function ArticleTileSkeleton() {
  return (
    <MeasuredSkeleton label="Loading" announce={false}>
      <ArticleTile a={SAMPLE_ARTICLE} />
    </MeasuredSkeleton>
  );
}

export function PubMark({ p, className = "size-8 rounded-[var(--radius)]" }: { p: Pick<PublicationSummary, "name" | "image">; className?: string }) {
  return <Cover sizes="64px" src={p.image} seed={p.name} className={className} />;
}

export function PubRow({ p, action, highlight }: { p: PublicationSummary & { ratingCount?: number }; action?: React.ReactNode; highlight?: string }) {
  return (
    <div className="flex items-center gap-2.5 py-2">
      <PubLink slug={p.slug} className="flex min-w-0 flex-1 items-center gap-2.5">
        <PubMark p={p} />
        <span className="min-w-0 text-[14px] font-medium">
          <span className="block truncate">
            <Highlight text={p.name} q={highlight} />
          </span>
          <small className="block text-[12px] font-normal text-muted">
            {p.category}
            {p.ratingCount != null && (
              <>
                <Sep />
                {compact(p.ratingCount)} ratings
              </>
            )}
          </small>
        </span>
      </PubLink>
      {action}
    </div>
  );
}

export function PubRowSkeleton({ count = 3, announce = false }: { count?: number; announce?: boolean }) {
  return (
    <MeasuredSkeleton label="Loading publications" announce={announce}>
      {samples(SAMPLE_PUB, count).map((p) => (
        <PubRow key={p.id} p={p} action={<span className={buttonClass("secondary", "sm")}>Follow</span>} />
      ))}
    </MeasuredSkeleton>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-[var(--radius-lg)] border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="text-[15px] font-medium">{title}</p>
      {children && <div className="mt-1.5 text-[14px] text-muted">{children}</div>}
    </div>
  );
}
