/*
 * Discover: an editorial front page. Lead story with inline rating, Trending with ranks,
 * new-from-follows, a shelf per topic, "Because you read", readers' notes, a visual
 * category browser. Real data only (server: routes/discover.ts frontPage); sections
 * with nothing to show are left out rather than faked.
 */

import { useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { type ArticleCard, type DiscoverData, type RecentNote, WARM_ARTICLES } from "../../shared/types";
import { ArticleLink, ArticleTile, ArticleTileSkeleton, PubMark, PubRow, PubRowSkeleton } from "../components/articles";
import { FollowButton } from "../components/FollowButton";
import { openSearch } from "../components/Layout";
import { SignUpCard } from "../components/profile";
import { Seo } from "../components/Seo";
import { SAMPLE_ARTICLE, samples } from "../components/samples";
import { saveRating, useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { firstName, greeting, plural, relativeDate } from "../lib/format";
import { Cover } from "../ui/Cover";
import { Avatar, buttonClass, cx, Icon, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { StarPicker } from "../ui/stars";
import { notify } from "../ui/Toaster";

const num = (n: number) => n.toLocaleString("en-US");

function Section({ title, action, children, className }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx("mt-12 max-md:mt-9", className)}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-[22px] leading-tight font-semibold tracking-[-0.03em] max-md:text-[19px]">{title}</h2>
        {action && <span className="shrink-0 text-[13.5px] text-muted">{action}</span>}
      </div>
      {children}
    </section>
  );
}

/** Horizontal shelf: scroll-snapping on phones and desktop alike, bleeding to the screen edge. */
function Shelf({ items, loading, wide = false }: { items?: ArticleCard[]; loading?: boolean; wide?: boolean }) {
  const list = loading ? samples(SAMPLE_ARTICLE, 6) : (items ?? []);
  return (
    <div
      data-scroll-lock
      className="no-scrollbar -mx-[var(--gutter)] flex snap-x snap-mandatory scroll-px-[var(--gutter)] gap-3.5 overflow-x-auto px-[var(--gutter)] pb-1 md:gap-[18px]"
    >
      {list.map((a) => (
        <div key={a.id} className={cx("shrink-0 snap-start", wide ? "w-[240px] md:w-[280px]" : "w-[156px] md:w-[210px]")}>
          {loading ? <ArticleTileSkeleton /> : <ArticleTile a={a} />}
        </div>
      ))}
    </div>
  );
}

function Rating({ a }: { a: ArticleCard }) {
  if (!a.ratingCount) return <span className="text-muted">No ratings yet</span>;
  return (
    <span className="num inline-flex items-baseline gap-1.5">
      <b className="text-[22px] leading-none font-semibold tracking-[-0.04em] text-fg">{(a.avg ?? 0).toFixed(1)}</b>
      <span className="text-muted">avg · {plural(a.ratingCount, "rating")}</span>
    </span>
  );
}

/** Lead story: big cover, headline, excerpt, community rating and inline stars. */
function Lead({ a }: { a: ArticleCard }) {
  const { requireSignIn } = useUi();
  return (
    <article className="min-w-0">
      <ArticleLink a={a} className="group block">
        <Cover
          priority
          sizes="(max-width: 767px) 100vw, 720px"
          src={a.cover}
          seed={a.publication.name}
          className="aspect-[16/10] w-full rounded-[var(--radius-lg)] max-md:-mx-[var(--gutter)] max-md:w-[calc(100%+var(--gutter)*2)] max-md:rounded-none"
        />
        <span className="mt-4 flex items-center gap-2 text-[13px] text-muted">
          <PubMark p={a.publication} className="size-5 rounded-[5px]" />
          <span className="truncate">{a.publication.name}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{relativeDate(a.publishedAt)}</span>
        </span>
        <h2 className="mt-2 text-[34px] leading-[1.08] font-semibold tracking-[-0.045em] text-balance group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4 max-md:text-[27px]">
          {a.title}
        </h2>
        {(a.subtitle || a.excerpt) && (
          <p className="clamp-2 mt-2.5 max-w-[620px] text-[16px] leading-[1.55] text-muted-strong max-md:text-[15px]">{a.subtitle || a.excerpt}</p>
        )}
      </ArticleLink>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13.5px]">
        <Rating a={a} />
        <div className="flex items-center gap-2">
          <span className="text-muted">{a.myStars ? "Yours" : "Rate it"}</span>
          <StarPicker
            value={a.myStars}
            size="size-7"
            className="-mr-2 gap-0"
            label={`Rate ${a.title}`}
            onChange={(v) => {
              if (!requireSignIn("Sign up to rate this")) return;
              saveRating(a.id, v, null).then(
                () => notify("Rated", "On your Read shelf."),
                () => notify("Couldn't save your rating", "Your change was undone."),
              );
            }}
          />
        </div>
      </div>
    </article>
  );
}

/** Ranked list. Numbers are part of the design: large, tabular, quiet. */
function Trending({ items, compactList = false }: { items: ArticleCard[]; compactList?: boolean }) {
  return (
    <ol className={cx("grid", compactList ? "" : "md:grid-cols-2 md:gap-x-10")}>
      {items.map((a, i) => (
        <li key={a.id} className="border-b border-line last:border-b-0 md:[&:nth-last-child(2)]:border-b-0">
          <ArticleLink a={a} className="press group flex items-start gap-4 py-3.5">
            <span className="num w-7 shrink-0 text-[28px] leading-none font-semibold tracking-[-0.04em] text-muted">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="clamp-2 text-[15.5px] leading-[1.3] font-medium tracking-[-0.015em] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-2">
                {a.title}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">
                <span className="truncate">{a.publication.name}</span>
                {a.ratingCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="num shrink-0 text-fg">★ {(a.avg ?? 0).toFixed(1)}</span>
                    <span className="num shrink-0">({a.ratingCount})</span>
                  </>
                )}
              </span>
            </span>
            <Cover src={a.cover} seed={a.publication.name} sizes="64px" className="size-16 rounded-[10px]" />
          </ArticleLink>
        </li>
      ))}
    </ol>
  );
}

function NoteCard({ n }: { n: RecentNote }) {
  return (
    <Link to={`/a/${n.article.id}`} className="press flex h-full w-[272px] shrink-0 snap-start flex-col rounded-[var(--radius-lg)] bg-surface p-4 md:w-[300px]">
      <span className="flex items-center gap-2 text-[13px]">
        <Avatar name={n.user.name} src={n.user.image} size={26} />
        <b className="truncate font-medium">{n.user.name}</b>
        <span className="ml-auto shrink-0">
          <StarRow value={n.stars} size="size-3" />
        </span>
      </span>
      <q className="mt-3 line-clamp-4 flex-1 text-[15px] leading-[1.45] tracking-[-0.01em] before:content-['“'] after:content-['”']">{n.note}</q>
      <span className="mt-3 truncate text-[12.5px] text-muted">
        on <span className="text-fg">{n.article.title}</span>
      </span>
    </Link>
  );
}

function Notes({ notes }: { notes: RecentNote[] }) {
  return (
    <div
      data-scroll-lock
      className="no-scrollbar -mx-[var(--gutter)] flex snap-x snap-mandatory scroll-px-[var(--gutter)] items-stretch gap-3.5 overflow-x-auto px-[var(--gutter)] pb-1"
    >
      {notes.map((n) => (
        <NoteCard key={`${n.article.id}-${n.createdAt}-${n.user.name}`} n={n} />
      ))}
    </div>
  );
}

/** Visual category tiles: the latest real cover in the category, else a generated one. */
function Categories({ tiles }: { tiles: DiscoverData["categoryTiles"] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {tiles.map((t) => (
        <Link key={t.name} to={`/c/${encodeURIComponent(t.name)}`} className="press group relative block overflow-hidden rounded-[var(--radius-lg)]">
          <Cover
            src={t.cover}
            seed={t.name}
            sizes="(max-width: 767px) 45vw, 200px"
            priority={false}
            className="aspect-[4/3] w-full transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]"
          />
          <span className="absolute inset-0 bg-black/45" aria-hidden="true" />
          <span className="absolute inset-x-3 bottom-2.5 text-white">
            <span className="block text-[16px] font-semibold tracking-[-0.02em]">{t.name}</span>
            <span className="num block text-[12px] text-white/80">{plural(t.count, "publication")}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

/** Signed-out intro (phones only): one quiet line and the two ways in. */
/** Shown on a fresh deploy while the Worker fetches the first feeds (usually under a minute). */
function LibraryLoading({ publications, articles }: { publications: number; articles: number }) {
  return (
    <section aria-live="polite" className="flex flex-col items-start gap-3 rounded-[var(--radius-lg)] border border-line px-6 py-10 max-md:px-5">
      <span className="flex items-center gap-2.5 text-[13px] text-muted">
        <span className="size-2 animate-pulse rounded-full bg-fg" aria-hidden="true" />
        Setting up
      </span>
      <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.035em] text-balance">Stxcks is loading the library…</h2>
      <p className="max-w-[520px] text-[15.5px] leading-[1.5] text-muted">
        {publications
          ? `${publications.toLocaleString()} publications found. Fetching their latest posts${articles ? ` (${articles} so far)` : ""}. This page fills in by itself in a minute or so.`
          : "Getting the publication list ready. This page fills in by itself in a minute or so."}
      </p>
    </section>
  );
}

function Hero({ onSignUp, onSignIn }: { onSignUp: () => void; onSignIn: () => void }) {
  return (
    <section className="mt-7 md:hidden">
      <p className="max-w-[520px] text-[15.5px] leading-[1.5] text-muted">
        Rate what you read, keep a shelf, and find the posts other readers think are worth your time.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={onSignUp} className={buttonClass("primary", "md", "h-[44px]")}>
          Create free account
        </button>
        <button type="button" onClick={onSignIn} className={buttonClass("secondary", "md", "h-[44px]")}>
          Sign in
        </button>
      </div>
    </section>
  );
}

function LeadSkeleton() {
  return (
    <MeasuredSkeleton label="Loading Discover">
      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_380px]">
        <Lead a={{ ...SAMPLE_ARTICLE, cover: null }} />
        <div className="max-md:hidden">
          <Trending items={samples(SAMPLE_ARTICLE, 5)} compactList />
        </div>
      </div>
    </MeasuredSkeleton>
  );
}

export function Discover() {
  const { data, loading, refetch } = useQuery<DiscoverData>("/discover");
  // A brand-new deploy fills its library in the background; check back until it has stories.
  const warming = !!data && data.stats.articles < WARM_ARTICLES;
  useEffect(() => {
    if (!warming) return;
    const t = setInterval(() => void refetch(), 8000);
    return () => clearInterval(t);
  }, [warming, refetch]);
  const { openAddPublication, requireSignIn } = useUi();
  const { user, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const signedOut = !user && !sessionLoading;
  const resume = user?.onboarding && !user.onboarding.done;
  const signUp = () => requireSignIn("Create your account");
  const following = (data?.stats.following ?? 0) > 0;
  const trending = data?.trending ?? [];
  const sideTrending = trending.slice(0, 5);
  const moreTrending = trending.slice(5);
  // Each story appears once on the page, in reading order.
  const seen = new Set<number>([...(data?.lead ? [data.lead.id] : []), ...trending.map((a) => a.id)]);
  const fresh = (list: ArticleCard[] = []) =>
    list.filter((a) => {
      if (seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
  const follows = fresh(data?.fromFollows);
  const because = data?.because ? { ...data.because, articles: fresh(data.because.articles) } : null;
  const shelves = (data?.shelves ?? []).map((s) => ({ ...s, articles: fresh(s.articles) })).filter((s) => s.articles.length >= 3);

  return (
    <div className="shell pt-9 pb-12 max-md:pt-[max(14px,env(safe-area-inset-top))]">
      <Seo title="Stxcks" path="/" />

      {/* Phone header: title + search entry (a real input takes focus in the tap, see openSearch). */}
      <div className="md:hidden">
        <div className="mt-1 mb-4 flex items-baseline justify-between">
          {signedOut ? (
            <h1 className="flex items-center gap-2.5 text-[28px] leading-none font-semibold tracking-[-0.045em]">
              {/* Same 3-bar mark as the desktop header Logo. */}
              <span aria-hidden="true" className="grid size-[24px] grid-rows-3 gap-[3px]">
                <b className="rounded-[2px] bg-fg" />
                <b className="w-3/4 rounded-[2px] bg-fg" />
                <b className="w-1/2 rounded-[2px] bg-fg" />
              </span>
              Stxcks
            </h1>
          ) : (
            <span className="text-[28px] leading-none font-semibold tracking-[-0.045em]">Discover</span>
          )}
          {!signedOut && data?.user && (
            <span className="text-[13px] text-muted">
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
          className="press mb-6 flex h-[44px] items-center gap-2 rounded-[12px] bg-surface px-3.5 text-[16px] text-muted"
        >
          <Icon name="search" className="size-[18px]" />
          Search Stxcks
        </a>
      </div>

      {signedOut && <h1 className="sr-only max-md:hidden">Stxcks</h1>}

      {resume && (
        <Link to="/welcome" className="press mb-8 flex items-center gap-4 rounded-[var(--radius-lg)] bg-surface p-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Finish setting up Stxcks</span>
            <span className="block text-[13.5px] text-muted">Step {Math.min(user.onboarding!.step, 4)} of 4 · pick topics and follow a few publications</span>
          </span>
          <span className={buttonClass("primary", "sm")}>Continue</span>
        </Link>
      )}

      {!signedOut && (
        <h1 className="mb-7 text-[34px] leading-[1.1] font-semibold tracking-[-0.04em] max-md:sr-only">
          {data?.user ? `${greeting()}, ${firstName(data.user.name)}` : "Discover"}
        </h1>
      )}

      {/* Lead + Trending side column */}
      <div>
        {loading || !data ? (
          <>
            <LeadSkeleton />
            {signedOut && <Hero onSignUp={signUp} onSignIn={() => requireSignIn()} />}
          </>
        ) : warming ? (
          <LibraryLoading publications={data.stats.publications} articles={data.stats.articles} />
        ) : (
          <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0">
              {data.lead && <Lead a={data.lead} />}
              {/* Phones: the sign-up pitch follows the first story. */}
              {signedOut && <Hero onSignUp={signUp} onSignIn={() => requireSignIn()} />}
            </div>
            <aside aria-label="Trending" className="min-w-0">
              <div className="mb-1 flex items-baseline justify-between">
                <h2 className="text-[19px] font-semibold tracking-[-0.03em]">
                  {data.trendingRated ? "Trending on Stxcks" : "Fresh from popular publications"}
                </h2>
              </div>
              <Trending items={sideTrending} compactList />
            </aside>
          </div>
        )}
      </div>

      {following && data && follows.length > 0 && (
        <Section
          title="New from your follows"
          action={
            <Link to="/following" className="hover:text-fg">
              {data.stats.newFromFollows ? `${data.stats.newFromFollows} new this week` : "View all"}
            </Link>
          }
        >
          <Shelf items={follows} />
        </Section>
      )}

      {because && because.articles.length >= 3 && (
        <Section
          title={
            <>
              Because you liked <span className="text-muted">“{because.seed.title}”</span>
            </>
          }
        >
          <Shelf items={because.articles} />
        </Section>
      )}

      {data && data.notes.length > 0 && (
        <Section title="What readers are saying" action={`${num(data.activity.notes)} ${data.activity.notes === 1 ? "note" : "notes"}`}>
          <Notes notes={data.notes} />
        </Section>
      )}

      {signedOut && (
        <div className="mt-12 max-md:mt-9">
          <SignUpCard
            compactCard
            title="Keep a shelf of what you read"
            body="Rate articles, save them for later and follow the writers you like."
            onSignUp={signUp}
          />
        </div>
      )}

      {(loading ? [{ name: "Politics", reason: "popular" as const, articles: [] }] : shelves).map((s) => (
        <Section
          key={s.name}
          title={s.name}
          action={
            <Link to={`/c/${encodeURIComponent(s.name)}`} className="hover:text-fg">
              See all
            </Link>
          }
        >
          <Shelf items={s.articles} loading={loading} />
        </Section>
      ))}

      {moreTrending.length >= 3 && (
        <Section title="More worth reading">
          <Trending items={moreTrending} />
        </Section>
      )}

      {!following && follows.length >= 3 && (
        <Section title="Just published">
          <Shelf items={follows} />
        </Section>
      )}

      <Section title="Browse by topic">
        {data ? <Categories tiles={data.categoryTiles} /> : <div className="aspect-[4/1] rounded-[var(--radius-lg)] bg-surface" />}
      </Section>

      <Section
        title="Publications to follow"
        action={
          <button type="button" onClick={openAddPublication} className="press inline-flex min-h-[44px] items-center gap-1.5 hover:text-fg md:min-h-8">
            <Icon name="plus" className="size-3.5" /> Add by URL
          </button>
        }
      >
        <div className="grid gap-x-10 md:grid-cols-3">
          {loading || !data ? (
            <PubRowSkeleton />
          ) : (
            data.suggestions.map((p) => <PubRow key={p.id} p={p} action={<FollowButton slug={p.slug} following={false} />} />)
          )}
        </div>
      </Section>
    </div>
  );
}
