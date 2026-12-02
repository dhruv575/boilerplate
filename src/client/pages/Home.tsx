/*
 * Home: the newest post large, then the latest posts. Signed in: a "Following" tab with new
 * posts from the authors you follow. Authors to follow on the side (below on phones).
 * Real data only (server: routes/feed.ts); sections with nothing to show are left out.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import type { FeedData } from "../../shared/types";
import { useUi } from "../components/actions";
import { openSearch } from "../components/Layout";
import { LeadPost, PersonRow, PersonRowSkeleton, PostRow, PostRowSkeleton } from "../components/posts";
import { SignUpCard } from "../components/profile";
import { SAMPLE_POST } from "../components/samples";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { EmptyAction } from "../ui/feedback";
import { buttonClass, Icon } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { Segmented } from "../ui/tabs";

type Tab = "latest" | "following";

export function Home() {
  const { data, loading } = useQuery<FeedData>("/feed");
  const { requireSignIn } = useUi();
  const { user, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const signedOut = !user && !sessionLoading;
  const [tab, setTab] = useState<Tab>("latest");
  const [lead, ...rest] = data?.latest ?? [];
  const showFollowing = tab === "following" && !!user;
  const empty = !!data && !lead;

  return (
    <div className="shell pt-9 max-md:pt-safe-14 md:pb-12">
      <Seo title="Starter" path="/" />
      <h1 className="sr-only">Starter</h1>

      {/* Phone header: title + search entry (a real input takes focus in the tap, see openSearch). */}
      <div className="md:hidden">
        <p aria-hidden="true" className="mt-1 mb-4 flex items-center gap-2.5 text-28 leading-none font-semibold tracking-n045">
          {/* Same mark as the desktop header Logo. The page's one h1 is the sr-only one above. */}
          <span className="size-24px rounded-full bg-fg" />
          Starter
        </p>
        <a
          href="/search"
          onClick={(e) => {
            e.preventDefault();
            openSearch(navigate);
          }}
          className="press mb-6 flex h-tap items-center gap-2 rounded-r12 bg-surface px-3.5 text-16 text-muted"
        >
          <Icon name="search" className="size-18px" />
          Search posts and writers
        </a>
      </div>

      {loading || !data ? (
        <MeasuredSkeleton label="Loading posts">
          <div className="max-w-shell-760">
            <LeadPost p={SAMPLE_POST} />
          </div>
        </MeasuredSkeleton>
      ) : empty ? (
        <EmptyAction
          title="Nothing published yet"
          body="Be the first: write something worth reading."
          action={
            <Link to="/new" className={buttonClass("primary", "md")}>
              Write the first post
            </Link>
          }
        />
      ) : (
        <div className="grid gap-12 md:grid-cols-aside-300">
          <div className="min-w-0">
            {lead && <LeadPost p={lead} />}
            <div className="mt-10 flex items-center justify-between gap-4 border-b border-line pb-3">
              {user ? (
                <Segmented<Tab>
                  label="Posts"
                  value={tab}
                  onChange={(v) => v && setTab(v)}
                  options={[
                    { value: "latest", label: "Latest" },
                    { value: "following", label: "Following" },
                  ]}
                />
              ) : (
                <h2 className="text-19 font-semibold tracking-n030">Latest</h2>
              )}
              <a href="/rss.xml" className="press inline-flex min-h-tap items-center gap-1.5 text-13 text-muted hover:text-fg md:min-h-8">
                <Icon name="rss" className="size-4" />
                RSS
              </a>
            </div>
            {showFollowing ? (
              data.following.length ? (
                data.following.map((p) => <PostRow key={p.id} p={p} />)
              ) : (
                <EmptyAction title="Nothing here yet" body="Follow writers you like and their new posts land here." />
              )
            ) : (
              rest.map((p) => <PostRow key={p.id} p={p} />)
            )}
          </div>

          <aside aria-label="Writers to follow" className="min-w-0 self-start md:sticky md:top-84px">
            {signedOut && (
              <div className="mb-8">
                <SignUpCard
                  title="Start writing"
                  body="A free account gets you an editor, drafts, a page for your posts and an RSS feed."
                  onSignUp={() => requireSignIn("Create your account")}
                />
              </div>
            )}
            {(loading || data.people.length > 0) && (
              <>
                <h2 className="mb-1 text-16 font-semibold tracking-n020">Writers to follow</h2>
                {loading ? <PersonRowSkeleton /> : data.people.map((p) => <PersonRow key={p.handle} p={p} />)}
              </>
            )}
          </aside>
        </div>
      )}
      {loading && (
        <div className="mt-10 max-w-shell-760">
          <PostRowSkeleton count={3} announce={false} />
        </div>
      )}
    </div>
  );
}
