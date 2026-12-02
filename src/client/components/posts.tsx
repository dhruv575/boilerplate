/*
 * Shared rows and tiles: posts, rated posts, people and collections. One owner per
 * pattern (ui skill inventory); pages compose these, never restyle them.
 */
import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router";

import type { Author, CollectionSummary, PersonCard, PostCard, RatedCard } from "../../shared/types";
import { prefetch } from "../lib/api";
import { compact, isNew, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { AvgStars, Avatar, Sep, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { FollowButton } from "./FollowButton";
import { SAMPLE_COLLECTION, SAMPLE_PERSON, SAMPLE_POST, SAMPLE_RATED, samples } from "./samples";

/** Route chunks, preloaded alongside data on intent. */
export const preloadRoute = {
  post: () => import("../pages/Post").catch(() => undefined), // warm-up only; navigation handles failures
  profile: () => import("../pages/People").catch(() => undefined),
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

export const PostLink = ({ p, ...props }: Omit<LinkProps, "to"> & { p: Pick<PostCard, "id"> }) => (
  <PrefetchLink to={`/p/${p.id}`} data={`/posts/${p.id}`} chunk={preloadRoute.post} {...props} />
);
export const PersonLink = ({ handle, ...props }: Omit<LinkProps, "to"> & { handle: string }) => (
  <PrefetchLink to={`/u/${handle}`} data={`/users/${handle}`} chunk={preloadRoute.profile} {...props} />
);

/** Author name, linked to their profile when they have a handle. */
export function AuthorName({ a, className }: { a: Author; className?: string }) {
  return a.handle ? (
    <PersonLink handle={a.handle} className={className}>
      {a.name}
    </PersonLink>
  ) : (
    <span className={className}>{a.name}</span>
  );
}

/** Rail card: image, title, author | ★ avg */
export function PostTile({ p }: { p: PostCard }) {
  return (
    <PostLink p={p} className="group block min-w-0">
      <Cover sizes="(max-width: 767px) 150px, 210px" src={p.image} seed={p.title} className="aspect-3/2 w-full rounded-md" />
      <span className="clamp-2 mt-2.5 block text-14_5 leading-135 font-medium tracking-n010 group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-2">
        {p.title}
      </span>
      <span className="mt-1 flex items-center gap-1.5 text-12_5 text-muted">
        <span className="truncate">{p.author.name}</span>
        {p.avg != null && (
          <>
            <Sep />
            <AvgStars avg={p.avg} />
          </>
        )}
      </span>
    </PostLink>
  );
}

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
          // oxlint-disable-next-line stxcks/no-index-key -- split() parts are positional and the list is rebuilt per render, never reordered.
          <mark key={i} className="rounded-r2 bg-mark text-fg">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** List row: image thumb, title, excerpt, New | author | date | ★. */
export function PostRow({ p, compactRow = false, highlight, action }: { p: PostCard; compactRow?: boolean; highlight?: string; action?: ReactNode }) {
  const fresh = isNew(p.createdAt);
  return (
    <div className="flex items-start gap-3.5 border-b border-line py-3.5 last:border-b-0">
      <PostLink p={p} className="shrink-0" tabIndex={-1} aria-hidden="true">
        <Cover sizes="84px" src={p.image} seed={p.title} className={compactRow ? "size-16 rounded-sm" : "h-14 w-84px rounded-sm max-md:size-16"} />
      </PostLink>
      <div className="min-w-0 flex-1">
        <PostLink p={p} className="block text-15 leading-135 font-medium tracking-n010 hover:underline hover:decoration-line-strong hover:underline-offset-2">
          <Highlight text={p.title} q={highlight} />
        </PostLink>
        {!compactRow && p.excerpt && <p className="clamp-1 mt-3px text-13_5 leading-145 text-muted max-md:hidden">{p.excerpt}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-12_5 text-muted">
          {fresh && (
            <>
              <span className="font-medium text-new">New</span>
              <Sep />
            </>
          )}
          <AuthorName a={p.author} className="hover:text-fg" />
          <Sep />
          <span>{relativeDate(p.createdAt)}</span>
          {p.avg != null && (
            <>
              <Sep />
              <AvgStars avg={p.avg} />
            </>
          )}
          {p.myStars != null && <span className="sr-only">You rated {p.myStars}</span>}
        </div>
      </div>
      {action}
    </div>
  );
}

/** One person's rating of a post: the PostRow, then their stars and note. */
export function RatedRow({ p }: { p: RatedCard }) {
  return (
    <div className="border-b border-line last:border-b-0 [&>div]:border-b-0">
      <PostRow p={p} />
      <div className="-mt-2.5 flex flex-col gap-1 pb-3.5 pl-98px max-md:pl-78px">
        <StarRow value={p.theirStars} size="size-3.5" />
        {p.theirNote && <p className="text-14 leading-150 text-muted-strong">“{p.theirNote}”</p>}
      </div>
    </div>
  );
}

export function RatedRowSkeleton({ count = 3, label = "Loading ratings", announce }: { count?: number; label?: string; announce?: boolean }) {
  return (
    <MeasuredSkeleton label={label} announce={announce}>
      {samples(SAMPLE_RATED, count).map((p) => (
        <RatedRow key={p.id} p={p} />
      ))}
    </MeasuredSkeleton>
  );
}

/** Loading rows: the real PostRow, measured by Skullet over inert samples. */
export function PostRowSkeleton({
  count = 4,
  compactRow,
  label = "Loading posts",
  announce,
}: {
  count?: number;
  compactRow?: boolean;
  label?: string;
  announce?: boolean;
}) {
  return (
    <MeasuredSkeleton label={label} announce={announce}>
      {samples(SAMPLE_POST, count).map((p) => (
        <PostRow key={p.id} p={p} compactRow={compactRow} />
      ))}
    </MeasuredSkeleton>
  );
}

/** A person: avatar, name, @handle | posts, and a follow button (hidden on your own row). */
export function PersonRow({ p, highlight, self = false }: { p: PersonCard; highlight?: string; self?: boolean }) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
      <PersonLink handle={p.handle} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar name={p.name} src={p.image} size={36} />
        <span className="min-w-0">
          <span className="block truncate text-14_5 font-medium">
            <Highlight text={p.name} q={highlight} />
          </span>
          <small className="block truncate text-12_5 text-muted">
            @{p.handle}
            <Sep />
            {compact(p.posts)} {p.posts === 1 ? "post" : "posts"}
          </small>
        </span>
      </PersonLink>
      {!self && <FollowButton handle={p.handle} following={p.following} />}
    </div>
  );
}

export function PersonRowSkeleton({ count = 3, announce = false }: { count?: number; announce?: boolean }) {
  return (
    <MeasuredSkeleton label="Loading people" announce={announce}>
      {Array.from({ length: count }, (_, i) => (
        <PersonRow key={`sample-${String(i)}`} p={SAMPLE_PERSON} />
      ))}
    </MeasuredSkeleton>
  );
}

/** Collection tile: up to three images, name, owner | n posts. */
export function CollectionTile({ c, showOwner = false }: { c: CollectionSummary; showOwner?: boolean }) {
  const covers = [0, 1, 2].map((i) => c.covers[i] ?? null);
  return (
    <PrefetchLink to={`/l/${c.id}`} data={`/collections/${c.id}`} className="group block min-w-0">
      <span className="grid aspect-3/2 grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-md">
        {covers.map((src, i) => (
          <Cover
            // oxlint-disable-next-line stxcks/no-index-key -- fixed three-slot mosaic; positions never reorder.
            key={`${c.id}-${String(i)}`}
            sizes="120px"
            src={src}
            seed={`${c.name}${String(i)}`}
            className={i === 0 ? "row-span-2 h-full w-full" : "h-full w-full"}
          />
        ))}
      </span>
      <span className="mt-2.5 block truncate text-14_5 font-medium group-hover:underline">{c.name}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-12_5 text-muted">
        {showOwner && (
          <>
            <span className="truncate">{c.owner.name}</span>
            <Sep />
          </>
        )}
        {c.itemCount} {c.itemCount === 1 ? "post" : "posts"}
      </span>
    </PrefetchLink>
  );
}

export function CollectionTileSkeleton({ count = 2 }: { count?: number }) {
  return (
    <MeasuredSkeleton label="Loading collections" announce={false}>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {samples(SAMPLE_COLLECTION, count).map((c) => (
          <CollectionTile key={c.id} c={c} />
        ))}
      </div>
    </MeasuredSkeleton>
  );
}
