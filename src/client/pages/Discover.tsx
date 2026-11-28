import { Fragment, useState } from "react";
import { Seo } from "../components/Seo";
import { Link, useNavigate } from "react-router";
import { openSearch } from "../components/Layout";
import type { ArticleCard, DiscoverData } from "../../shared/types";
import { CATEGORIES } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, ArticleTile, ArticleTileSkeleton, Empty, PubRow, PubRowSkeleton } from "../components/articles";
import { MeasuredSkeleton } from "../ui/skeleton";
import { SAMPLE_ARTICLE, samples } from "../components/samples";
import { FollowButton } from "../components/FollowButton";
import { useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { firstName, greeting, plural } from "../lib/format";
import { Icon, buttonClass } from "../ui/primitives";
import { useSession } from "../lib/auth";
import { SignUpCard } from "../components/profile";
import { PillTabs } from "../ui/tabs";

function Heading({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <h2 className="mb-3.5 flex items-baseline justify-between text-[18px] font-medium tracking-[-0.02em]">
      {children}
      {action && <span className="text-[13px] font-normal tracking-normal text-muted">{action}</span>}
    </h2>
  );
}

function subline(d: DiscoverData) {
  if (d.user && d.stats.following > 0) {
    return `${plural(d.stats.newFromFollows, "new post")} from the ${plural(d.stats.following, "publication")} you follow.`;
  }
  return `${d.stats.articles.toLocaleString("en-US")} articles from ${plural(d.stats.publications, "publication")}.`;
}

/** Signed-out intro: what Stacks is, and the two ways in. No eyebrow, no gradient. */
function Hero({ data, onSignUp, onSignIn }: { data?: DiscoverData; onSignUp: () => void; onSignIn: () => void }) {
  return (
    <section className="mb-2 max-md:mt-1 max-md:mb-6 md:mb-0">
      <h1 className="max-w-[720px] text-[40px] leading-[1.05] font-semibold tracking-[-0.045em] text-balance max-md:text-[30px]">
        Goodreads for Substack
      </h1>
      <p className="mt-3 max-w-[560px] text-[16px] leading-[1.55] text-muted max-md:text-[15px]">
        Rate what you read, keep a shelf, and see what other readers think
        {data ? ` of ${data.stats.articles.toLocaleString("en-US")} articles from ${data.stats.publications.toLocaleString("en-US")} publications.` : "."}
      </p>
      <div className="mt-5 flex gap-2.5 max-md:grid max-md:grid-cols-2">
        <button type="button" onClick={onSignUp} className={buttonClass("primary", "md")}>
          Create free account
        </button>
        <button type="button" onClick={onSignIn} className={buttonClass("secondary", "md")}>
          Sign in
        </button>
      </div>
    </section>
  );
}

function Chips({ names }: { names: readonly string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {names.map((n) => (
        <Link
          key={n}
          to={`/c/${encodeURIComponent(n)}`}
          className="press inline-flex h-8 items-center rounded-full border border-line-strong px-[13px] text-[13px] hover:bg-surface-subtle max-md:h-11"
        >
          {n}
        </Link>
      ))}
    </div>
  );
}

function Rail({ items, loading }: { items?: ArticleCard[]; loading: boolean }) {
  return (
    <div className="no-scrollbar -mx-[var(--gutter)] flex gap-3 overflow-x-auto px-[var(--gutter)] md:mx-0 md:grid md:grid-cols-5 md:gap-[18px] md:overflow-visible md:px-0">
      {loading
        ? samples(SAMPLE_ARTICLE, 5).map((a) => (
            <div key={a.id} className="w-[150px] shrink-0 md:w-auto">
              <ArticleTileSkeleton />
            </div>
          ))
        : items?.map((a) => (
            <div key={a.id} className="w-[150px] shrink-0 md:w-auto">
              <ArticleTile a={a} />
            </div>
          ))}
    </div>
  );
}

function CategoryList({ name }: { name: string }) {
  const q = useQuery<{ articles: ArticleCard[] }>(`/categories/${encodeURIComponent(name)}`);
  if (q.loading) return <ArticleRowSkeleton compactRow />;
  if (!q.data?.articles.length) return <Empty title={`Nothing in ${name} yet`} />;
  return (
    <div>
      {q.data.articles.map((a) => (
        <ArticleRow key={a.id} a={a} compactRow />
      ))}
    </div>
  );
}

export function Discover() {
  const { data, loading } = useQuery<DiscoverData>("/discover");
  const { openAddPublication, requireSignIn } = useUi();
  const { user, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const signedOut = !user && !sessionLoading;
  const resume = user?.onboarding && !user.onboarding.done;
  const [tab, setTab] = useState("for-you");
  const signUp = () => requireSignIn("Create your account");

  const followsTitle = data?.followsMode === "latest" ? "Latest posts" : "New from your follows";
  const mobileTabs = [
    { value: "for-you", label: "For you" },
    { value: "top", label: "Top this week" },
    ...(data?.categories.slice(0, 6).map((c) => ({ value: `c:${c.name}`, label: c.name })) ?? []),
  ];

  return (
    <div className="shell pt-9 pb-10 max-md:pt-[max(14px,env(safe-area-inset-top))]">
      <Seo title="Stacks" path="/" />
      {signedOut && <Hero data={data} onSignUp={signUp} onSignIn={() => requireSignIn()} />}
      {resume && (
        <Link to="/welcome" className="press mb-6 flex items-center gap-4 rounded-[var(--radius-lg)] bg-surface p-4 max-md:mt-2 md:mb-8">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Finish setting up Stacks</span>
            <span className="block text-[13.5px] text-muted">
              Step {Math.min(user.onboarding!.step, 4)} of 4 · pick topics and follow a few publications
            </span>
          </span>
          <span className={buttonClass("primary", "sm")}>Continue</span>
        </Link>
      )}
      {/* Desktop greeting */}
      <div className={signedOut ? "hidden" : "max-md:hidden"}>
        <MeasuredSkeleton label="Loading Discover" announce={false} loading={loading || !data}>
          <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.04em]">
            {data?.user ? `${greeting()}, ${firstName(data.user.name)}` : `${greeting()}${data ? "" : ", Reader"}`}
          </h1>
          <p className="mt-2 text-[15px] text-muted">{data ? subline(data) : "12 new posts from the 8 publications you follow."}</p>
        </MeasuredSkeleton>
      </div>

      {/* Mobile header */}
      <div className="md:hidden">
        {!signedOut && <h1 className="mt-2 mb-4 text-[30px] leading-[1.1] font-semibold tracking-[-0.04em]">Discover</h1>}
        <a
          href="/search"
          onClick={(e) => {
            e.preventDefault();
            openSearch(navigate);
          }}
          className="flex h-[44px] items-center gap-2 rounded-[12px] bg-surface px-3.5 text-[16px] text-muted"
        >
          <Icon name="search" className="size-[18px]" />
          Search Stacks
        </a>
        <PillTabs label="Discover sections" value={tab} onChange={setTab} options={mobileTabs} className="-mx-[var(--gutter)] mt-4 mb-1 px-[var(--gutter)]" />
      </div>

      {tab.startsWith("c:") ? (
        <div className="mt-4 md:hidden">
          <CategoryList name={tab.slice(2)} />
        </div>
      ) : tab === "top" ? (
        <div className="mt-4 md:hidden">
          {loading ? <ArticleRowSkeleton compactRow /> : data?.top.map((a) => <ArticleRow key={a.id} a={a} compactRow />)}
        </div>
      ) : null}

      <div className={tab === "for-you" ? "" : "max-md:hidden"}>
        <section aria-label="Top rated this week" className="mt-[34px] mb-11 max-md:mt-[18px] max-md:mb-[26px]">
          <h2 className="sr-only">Top rated this week</h2>
          <Rail items={data?.top} loading={loading} />
        </section>

        <div className="grid gap-12 md:grid-cols-[1fr_300px]">
          <section>
            <Heading action={data?.followsMode === "follows" ? <Link to="/following" className="hover:text-fg">View all</Link> : undefined}>
              {followsTitle}
            </Heading>
            {loading ? (
              <ArticleRowSkeleton />
            ) : data?.fromFollows.length ? (
              <div>
                {data.fromFollows.map((a, i) => (
                  <Fragment key={a.id}>
                    <ArticleRow a={a} />
                    {signedOut && i === 3 && (
                      <div className="my-3">
                        <SignUpCard compactCard title="Keep a shelf of what you read" body="Rate articles, save them for later and follow the writers you like." onSignUp={signUp} />
                      </div>
                    )}
                  </Fragment>
                ))}
              </div>
            ) : (
              <Empty title="No posts yet">Run npm run seed:demo, or add a publication by URL.</Empty>
            )}
          </section>

          <aside className="max-md:hidden">
            <section className="mb-8">
              <h3 className="mb-3 text-[14px] font-medium">Browse by category</h3>
              <div>
                {loading ? (
                  <MeasuredSkeleton label="Loading categories" announce={false} className="w-full">
                    <Chips names={CATEGORIES.slice(0, 10)} />
                  </MeasuredSkeleton>
                ) : (
                  <Chips names={data?.categories.map((c) => c.name) ?? []} />
                )}
              </div>
            </section>
            <section>
              <h3 className="mb-3 text-[14px] font-medium">Publications to follow</h3>
              {loading
                ? <PubRowSkeleton />
                : data?.suggestions.map((p) => <PubRow key={p.id} p={p} action={<FollowButton slug={p.slug} following={false} />} />)}
              <button
                type="button"
                onClick={openAddPublication}
                className="press mt-3 inline-flex min-h-[32px] items-center gap-1.5 text-[13px] text-muted hover:text-fg"
              >
                <Icon name="plus" className="size-3.5" /> Add a publication by URL
              </button>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
