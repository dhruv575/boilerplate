import { Link } from "react-router";
import type { ArticleCard as Card, PublicationSummary } from "../../shared/types";
import { compact, isNew, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { useState } from "react";
import { motion } from "motion/react";
import { DrawnCheck, EASE, Spinner } from "../ui/motion";
import { notify } from "../ui/Toaster";
import { AvgStars, Icon, Skeleton, cx } from "../ui/primitives";
import { setShelf, useUi } from "./shelf";

function Dot() {
  return <span aria-hidden="true">·</span>;
}

/** Rail card: cover, title, publication · ★ avg */
export function ArticleTile({ a }: { a: Card }) {
  return (
    <Link to={`/a/${a.id}`} className="group block min-w-0">
      <Cover src={a.cover} seed={a.publication.name} className="aspect-[3/2] w-full rounded-[var(--radius)]" />
      <span className="clamp-2 mt-2.5 block text-[14.5px] leading-[1.35] font-medium tracking-[-0.01em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-2">
        {a.title}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
        <span className="truncate">{a.publication.name}</span>
        {a.avg != null && (
          <>
            <Dot />
            <AvgStars avg={a.avg} />
          </>
        )}
      </span>
    </Link>
  );
}

export function ArticleTileSkeleton() {
  return (
    <div>
      <Skeleton className="aspect-[3/2] w-full rounded-[var(--radius)]" />
      <Skeleton className="mt-3 h-4 w-11/12" />
      <Skeleton className="mt-2 h-3 w-1/2" />
    </div>
  );
}

/**
 * Row action, modeled on Cosign's connect button: label stays put while busy (spinner
 * swaps in for the icon), the state flips optimistically, a check draws itself on
 * success, and a failure rolls back with a toast.
 */
function ShelfAction({ a }: { a: Card }) {
  const { requireSignIn } = useUi();
  const [busy, setBusy] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const read = a.myStatus === "read";
  const on = a.myStatus === "want" || read;
  const label = read ? "Read" : "Want to read";
  return (
    <motion.button
      layout="size"
      type="button"
      aria-pressed={on}
      aria-busy={busy}
      transition={{ layout: { duration: 0.2, ease: EASE } }}
      className={cx(
        "press inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-[var(--radius)] border px-3 text-[13px] font-medium whitespace-nowrap",
        on ? "border-transparent bg-surface text-fg" : "border-line-strong text-fg hover:bg-surface-subtle",
      )}
      onClick={async (e) => {
        e.preventDefault();
        if (busy || !requireSignIn()) return;
        const next = read ? "read" : on ? null : "want";
        if (next === "read") return; // Read is set by rating; the article page changes it.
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
      {busy ? <Spinner className="size-3.5" /> : on ? justSaved ? <DrawnCheck /> : <Icon name="check" className="size-3.5" /> : null}
      <motion.span layout="position">{label}</motion.span>
    </motion.button>
  );
}

/** List row: cover thumb, title, excerpt, New · publication · date · ★, and a shelf action. */
export function ArticleRow({ a, action = true, compactRow = false }: { a: Card; action?: boolean; compactRow?: boolean }) {
  const fresh = isNew(a.publishedAt);
  return (
    <div className="flex items-start gap-3.5 border-b border-line py-3.5 last:border-b-0">
      <Link to={`/a/${a.id}`} className="shrink-0" tabIndex={-1} aria-hidden="true">
        <Cover
          src={a.cover}
          seed={a.publication.name}
          className={compactRow ? "size-16 rounded-[var(--radius-sm)]" : "h-14 w-[84px] rounded-[var(--radius-sm)] max-md:size-16"}
        />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/a/${a.id}`} className="block text-[15px] leading-[1.35] font-medium tracking-[-0.01em] hover:underline hover:decoration-line-strong hover:underline-offset-2">
          {a.title}
        </Link>
        {!compactRow && a.excerpt && <p className="clamp-1 mt-[3px] text-[13.5px] leading-[1.45] text-muted max-md:hidden">{a.excerpt}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
          {fresh && (
            <>
              <span className="font-medium text-new">New</span>
              <Dot />
            </>
          )}
          <Link to={`/p/${a.publication.slug}`} className="hover:text-fg">
            {a.publication.name}
          </Link>
          <Dot />
          <span>{relativeDate(a.publishedAt)}</span>
          {a.avg != null && (
            <>
              <Dot />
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

export function ArticleRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex gap-3.5 border-b border-line py-3.5 last:border-b-0">
          <Skeleton className="h-14 w-[84px] max-md:size-16" />
          <div className="flex-1">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="mt-2 h-3 w-full max-md:hidden" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PubMark({ p, className = "size-8 rounded-[var(--radius)]" }: { p: Pick<PublicationSummary, "name" | "image">; className?: string }) {
  return <Cover src={p.image} seed={p.name} className={className} />;
}

export function PubRow({
  p,
  action,
}: {
  p: PublicationSummary & { ratingCount?: number };
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 py-2">
      <Link to={`/p/${p.slug}`} className="flex min-w-0 flex-1 items-center gap-2.5">
        <PubMark p={p} />
        <span className="min-w-0 text-[14px] font-medium">
          <span className="block truncate">{p.name}</span>
          <small className="block text-[12px] font-normal text-muted">
            {p.category}
            {p.ratingCount != null && ` · ${compact(p.ratingCount)} ratings`}
          </small>
        </span>
      </Link>
      {action}
    </div>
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
