/*
 * Shared rows: posts and people. One owner per
 * pattern (ui skill inventory); pages compose these, never restyle them.
 */
import type { ReactNode } from "react";
import { Link, type LinkProps } from "react-router";

import type { Author, PersonCard, PostCard } from "../../shared/types";
import { prefetch } from "../lib/api";
import { clock, compact, longDate, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Avatar, cx, HeartIcon, Icon, Sep } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { FollowButton } from "./FollowButton";
import { SAMPLE_PERSON, SAMPLE_POST, samples } from "./samples";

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
          // oxlint-disable-next-line app/no-index-key -- split() parts are positional and the list is rebuilt per render, never reordered.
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

/** Status words for the author's own lists. */
function statusLine(p: PostCard) {
  if (p.status === "draft") return `Draft, edited ${relativeDate(p.updatedAt)}`;
  if (p.status === "scheduled") return `Scheduled for ${longDate(p.publishedAt ?? 0)}, ${clock(p.publishedAt ?? 0)}`;
  return null;
}

/** Date | n min read | heart n | comments n (counts only when non-zero). */
export function PostMeta({ p, className }: { p: PostCard; className?: string }) {
  const status = statusLine(p);
  return (
    <span className={cx("flex flex-wrap items-center gap-y-1 text-12_5 text-muted", className)}>
      {status ? (
        // Dates depend on the visitor's clock and time zone; the server's may differ.
        <span suppressHydrationWarning className={p.status === "scheduled" ? "font-medium text-new" : "font-medium text-muted-strong"}>
          {status}
        </span>
      ) : (
        <span suppressHydrationWarning>{p.publishedAt ? relativeDate(p.publishedAt) : ""}</span>
      )}
      <Sep />
      <span className="whitespace-nowrap">{p.readingMinutes} min read</span>
      {p.likeCount > 0 && (
        <>
          <Sep />
          <span className="num inline-flex items-center gap-1 whitespace-nowrap">
            <HeartIcon filled={p.liked} className="size-3.5" />
            {compact(p.likeCount)}
            <span className="sr-only">{p.likeCount === 1 ? "like" : "likes"}</span>
          </span>
        </>
      )}
      {p.commentCount > 0 && (
        <>
          <Sep />
          <span className="num inline-flex items-center gap-1 whitespace-nowrap">
            <Icon name="comment" className="size-3.5" />
            {compact(p.commentCount)}
            <span className="sr-only">{p.commentCount === 1 ? "comment" : "comments"}</span>
          </span>
        </>
      )}
    </span>
  );
}

/** List row: author, title, subtitle, meta; the cover as a thumbnail on the right. `to` overrides the link (an author's draft opens the editor). */
export function PostRow({
  p,
  highlight,
  showAuthor = true,
  to,
  action,
}: {
  p: PostCard;
  highlight?: string;
  showAuthor?: boolean;
  to?: string;
  action?: ReactNode;
}) {
  const href = to ?? `/p/${p.id}`;
  return (
    <article className="flex items-start gap-4 border-b border-line py-5 last:border-b-0 md:gap-6">
      <div className="min-w-0 flex-1">
        {showAuthor && (
          <span className="mb-2 flex items-center gap-2 text-13 text-muted-strong">
            <Avatar name={p.author.name} src={p.author.image} size={20} />
            <AuthorName a={p.author} className="truncate hover:text-fg" />
          </span>
        )}
        <PrefetchLink to={href} data={`/posts/${p.id}`} chunk={preloadRoute.post} className="group block">
          <h3 className="text-18 leading-130 font-semibold tracking-n020 text-balance group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4 max-md:text-17">
            <Highlight text={p.title} q={highlight} />
          </h3>
          {(p.subtitle || p.excerpt) && (
            <p className="clamp-2 mt-1 text-14_5 leading-150 text-muted">
              <Highlight text={p.subtitle || p.excerpt} q={highlight} />
            </p>
          )}
        </PrefetchLink>
        <PostMeta p={p} className="mt-2.5" />
      </div>
      {p.cover && (
        <PrefetchLink to={href} data={`/posts/${p.id}`} className="shrink-0" tabIndex={-1} aria-hidden="true">
          <Cover sizes="120px" src={p.cover} seed={p.title} className="aspect-4/3 w-30 rounded-md max-md:w-20" />
        </PrefetchLink>
      )}
      {action}
    </article>
  );
}

/** The newest post, large: cover, title, subtitle, byline. */
export function LeadPost({ p }: { p: PostCard }) {
  return (
    <article className="min-w-0">
      <PostLink p={p} className="group block">
        <Cover priority sizes="(max-width: 767px) calc(100vw - 40px), 760px" src={p.cover} seed={p.title} className="aspect-2/1 w-full rounded-lg" />
        <h2 className="mt-5 text-32 leading-110 font-semibold tracking-n040 text-balance group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4 max-md:text-26">
          {p.title}
        </h2>
        {p.subtitle && <p className="mt-2 max-w-620px text-17 leading-150 text-muted-strong max-md:text-16">{p.subtitle}</p>}
      </PostLink>
      <div className="mt-3.5 flex flex-wrap items-center gap-2 text-13 text-muted">
        <Avatar name={p.author.name} src={p.author.image} size={22} />
        <AuthorName a={p.author} className="font-medium text-fg hover:underline" />
        <PostMeta p={p} className="text-13" />
      </div>
    </article>
  );
}

/** Loading rows: the real PostRow, measured by Skullet over inert samples. */
export function PostRowSkeleton({ count = 4, label = "Loading posts", announce }: { count?: number; label?: string; announce?: boolean }) {
  return (
    <MeasuredSkeleton label={label} announce={announce}>
      {samples(SAMPLE_POST, count).map((p) => (
        <PostRow key={p.id} p={p} />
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
