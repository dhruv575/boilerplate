/*
 * Discover: the front page. Lead post with inline rating, Trending (ranked by the trending
 * cron), new from people you follow, notes, latest posts and people to follow. Real data
 * only (server: routes/feed.ts); sections with nothing to show are left out.
 */
import { Link, useNavigate } from "react-router";

import type { FeedData, PostCard, RecentNote } from "../../shared/types";
import { saveRating, useUi } from "../components/actions";
import { openSearch } from "../components/Layout";
import { PersonRow, PersonRowSkeleton, PostLink, PostRow, PostRowSkeleton, PostTile } from "../components/posts";
import { SignUpCard } from "../components/profile";
import { SAMPLE_POST, samples } from "../components/samples";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { firstName, greeting, plural, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { EmptyAction } from "../ui/feedback";
import { Avatar, buttonClass, cx, Icon, Sep, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { StarPicker } from "../ui/stars";
import { notify } from "../ui/Toaster";

function Section({ title, action, children, className }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx("mt-12 max-md:mt-9", className)}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-22 leading-tight font-semibold tracking-n030 max-md:text-19">{title}</h2>
        {action && <span className="shrink-0 text-13_5 text-muted">{action}</span>}
      </div>
      {children}
    </section>
  );
}

/** Horizontal shelf: scroll-snapping on phones and desktop alike, bleeding to the screen edge. */
function Rail({ items }: { items: PostCard[] }) {
  return (
    <div data-scroll-lock className="no-scrollbar -mx-gutter flex snap-x snap-mandatory scroll-px-gutter gap-3.5 overflow-x-auto px-gutter pb-1 md:gap-18px">
      {items.map((p) => (
        <div key={p.id} className="w-156px shrink-0 snap-start md:w-210px">
          <PostTile p={p} />
        </div>
      ))}
    </div>
  );
}

function Rating({ p }: { p: PostCard }) {
  if (!p.ratingCount) return <span className="text-muted">No ratings yet</span>;
  return (
    <span className="num inline-flex items-baseline gap-1.5">
      <b className="text-22 leading-none font-semibold tracking-n040 text-fg">{(p.avg ?? 0).toFixed(1)}</b>
      <span className="text-muted">
        <Sep className="mx-0.5" />
        {plural(p.ratingCount, "rating")}
      </span>
    </span>
  );
}

/** Lead post: big image, headline, excerpt, community rating and inline stars. */
function Lead({ p }: { p: PostCard }) {
  const { requireSignIn } = useUi();
  return (
    <article className="min-w-0">
      <PostLink p={p} className="group block">
        <Cover priority sizes="(max-width: 767px) calc(100vw - 40px), 720px" src={p.image} seed={p.title} className="aspect-16/10 w-full rounded-lg" />
        <span className="mt-4 flex items-center gap-2 text-13 text-muted">
          <Avatar name={p.author.name} src={p.author.image} size={20} />
          <span className="truncate">{p.author.name}</span>
          <Sep />
          <span className="shrink-0">{relativeDate(p.createdAt)}</span>
        </span>
        <h2 className="mt-2 text-34 leading-108 font-semibold tracking-n045 text-balance group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4 max-md:text-27">
          {p.title}
        </h2>
        {p.excerpt && <p className="clamp-2 mt-2.5 max-w-620px text-16 leading-155 text-muted-strong max-md:text-15">{p.excerpt}</p>}
      </PostLink>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-13_5">
        <div className="flex items-center">
          <StarPicker
            value={p.myStars}
            size="size-7"
            className="-ml-1.5 gap-0"
            label={`Rate ${p.title}`}
            onChange={(v) => {
              if (!requireSignIn("Sign up to rate this")) return;
              saveRating(p.id, v, null).catch(() => notify("Couldn't save your rating", "Your change was undone."));
            }}
          />
        </div>
        <Rating p={p} />
      </div>
    </article>
  );
}

/** Ranked list. Numbers are part of the design: large, tabular, quiet. */
function Trending({ items }: { items: PostCard[] }) {
  return (
    <ol className="grid grid-cols-1">
      {items.map((p, i) => (
        <li key={p.id} className="border-b border-line last:border-b-0">
          <PostLink p={p} className="press group flex items-start gap-4 py-3.5">
            <span className="num w-7 shrink-0 text-28 leading-none font-semibold tracking-n040 text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="clamp-2 text-15_5 leading-130 font-medium tracking-n015 group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-2">
                {p.title}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-12_5 text-muted">
                <span className="truncate">{p.author.name}</span>
                {p.ratingCount > 0 && (
                  <>
                    <Sep />
                    <span className="num shrink-0 text-fg">★ {(p.avg ?? 0).toFixed(1)}</span>
                    <span className="num shrink-0">({p.ratingCount})</span>
                  </>
                )}
              </span>
            </span>
            <Cover src={p.image} seed={p.title} sizes="64px" className="size-16 rounded-r10" />
          </PostLink>
        </li>
      ))}
    </ol>
  );
}

function NoteCard({ n }: { n: RecentNote }) {
  return (
    <PostLink p={n.post} className="press flex h-full w-272px shrink-0 snap-start flex-col rounded-lg bg-surface p-4 md:w-300px">
      <span className="flex items-center gap-2 text-13">
        <Avatar name={n.user.name} src={n.user.image} size={26} />
        <b className="truncate font-medium">{n.user.name}</b>
        <span className="ml-auto shrink-0">
          <StarRow value={n.stars} size="size-3" />
        </span>
      </span>
      <q className="mt-3 line-clamp-4 flex-1 text-15 leading-145 tracking-n010 before:content-quote-open after:content-quote-close">{n.note}</q>
      <span className="mt-3 truncate text-12_5 text-muted-strong">
        on <span className="text-fg">{n.post.title}</span>
      </span>
    </PostLink>
  );
}

function LeadSkeleton() {
  return (
    <MeasuredSkeleton label="Loading Discover">
      <div className="grid gap-10 md:grid-cols-aside-380">
        <Lead p={SAMPLE_POST} />
        <div className="max-md:hidden">
          <Trending items={samples(SAMPLE_POST, 5)} />
        </div>
      </div>
    </MeasuredSkeleton>
  );
}

export function Discover() {
  const { data, loading } = useQuery<FeedData>("/feed");
  const { requireSignIn } = useUi();
  const { user, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const signedOut = !user && !sessionLoading;
  const [lead, ...trending] = data?.trending ?? [];
  // Each post appears once on the page, in reading order.
  const seen = new Set<number>((data?.trending ?? []).map((p) => p.id));
  const fresh = (list: PostCard[] = []) =>
    list.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  const follows = fresh(data?.following);
  const latest = fresh(data?.latest);
  const empty = !!data && !lead;

  return (
    <div className="shell pt-9 max-md:pt-safe-14 md:pb-12">
      <Seo title="Starter" path="/" />

      {/* Phone header: title + search entry (a real input takes focus in the tap, see openSearch). */}
      <div className="md:hidden">
        <div className="mt-1 mb-4 flex items-baseline justify-between">
          {signedOut ? (
            <p aria-hidden="true" className="flex items-center gap-2.5 text-28 leading-none font-semibold tracking-n045">
              {/* Same mark as the desktop header Logo. The page's one h1 is the sr-only one below. */}
              <span className="size-24px rounded-full bg-fg" />
              Starter
            </p>
          ) : (
            <span className="text-28 leading-none font-semibold tracking-n045">Discover</span>
          )}
          {!signedOut && data?.user && (
            // The greeting depends on the visitor's clock; the server's may differ.
            <span className="text-13 text-muted" suppressHydrationWarning>
              {greeting()}, {firstName(data.user.name)}
            </span>
          )}
        </div>
        <a
          href="/search"
          onClick={(e) => {
            e.preventDefault();
            openSearch(navigate);
          }}
          className="press mb-6 flex h-tap items-center gap-2 rounded-r12 bg-surface px-3.5 text-16 text-muted"
        >
          <Icon name="search" className="size-18px" />
          Search Starter
        </a>
      </div>

      {signedOut && <h1 className="sr-only">Starter</h1>}
      {!signedOut && (
        <h1 className="mb-7 text-34 leading-110 font-semibold tracking-n040 max-md:sr-only" suppressHydrationWarning>
          {data?.user ? `${greeting()}, ${firstName(data.user.name)}` : "Discover"}
        </h1>
      )}

      {loading || !data ? (
        <LeadSkeleton />
      ) : empty ? (
        <EmptyAction
          title="Nothing posted yet"
          body="Be the first: share something you made, found or think is worth a look."
          action={
            <Link to="/new" className={buttonClass("primary", "md")}>
              Write the first post
            </Link>
          }
        />
      ) : (
        <div className="grid gap-10 md:grid-cols-aside-380">
          <div className="min-w-0">{lead && <Lead p={lead} />}</div>
          {trending.length > 0 && (
            <aside aria-label="Trending" className="min-w-0">
              <h2 className="mb-1 text-19 font-semibold tracking-n030">Trending</h2>
              <Trending items={trending} />
            </aside>
          )}
        </div>
      )}

      {follows.length > 0 && (
        <Section title="From people you follow">
          <Rail items={follows} />
        </Section>
      )}

      {data && data.notes.length > 0 && (
        <Section title="What people are saying">
          <div
            data-scroll-lock
            className="no-scrollbar -mx-gutter flex snap-x snap-mandatory scroll-px-gutter items-stretch gap-3.5 overflow-x-auto px-gutter pb-1"
          >
            {data.notes.map((n) => (
              <NoteCard key={`${n.post.id}-${n.createdAt}-${n.user.name}`} n={n} />
            ))}
          </div>
        </Section>
      )}

      {signedOut && (
        <div className="mt-12 max-md:mt-9">
          <SignUpCard
            compactCard
            title="Share what you make"
            body="Post, rate what others share, keep collections and follow the people you like."
            onSignUp={() => requireSignIn("Create your account")}
          />
        </div>
      )}

      {(loading || latest.length > 0) && (
        <Section title="Latest">
          <div className="max-w-shell-760">{loading ? <PostRowSkeleton count={4} announce={false} /> : latest.map((p) => <PostRow key={p.id} p={p} />)}</div>
        </Section>
      )}

      {(loading || (data && data.people.length > 0)) && (
        <Section title="People to follow">
          <div className="grid gap-x-10 md:grid-cols-2">
            {loading || !data ? <PersonRowSkeleton /> : data.people.map((p) => <PersonRow key={p.handle} p={p} />)}
          </div>
        </Section>
      )}
    </div>
  );
}
