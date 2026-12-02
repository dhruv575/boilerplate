/*
 * Live search. The box (Layout SearchBox) writes ?q= after 180ms; this page reads it.
 * Previous results stay on screen (dimmed) while the next query loads, stale requests
 * are aborted by the query cache, matches are highlighted. Empty: recent searches and
 * people to follow.
 */
import { Link, useSearchParams } from "react-router";

import type { FeedData, SearchResults } from "../../shared/types";
import { SearchBox } from "../components/Layout";
import { PersonRow, PersonRowSkeleton, PostRow, PostRowSkeleton } from "../components/posts";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { EmptyAction } from "../ui/feedback";
import { cx, Icon } from "../ui/primitives";

const MIN = 2;
const RECENT_KEY = "starter-recent-searches";

function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
}
function remember(q: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6)));
  } catch {
    /* storage unavailable */
  }
}

export function Search() {
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const active = q.length >= MIN;
  const { data, loading, stale } = useQuery<SearchResults>(active ? `/search?q=${encodeURIComponent(q)}` : null, { keepPrevious: true });
  const shown = active ? data : undefined;
  const { user } = useSession();
  const hasResults = !!shown && (shown.posts.length > 0 || shown.people.length > 0);

  return (
    <div className="shell max-w-shell-760 pt-9 pb-10 max-md:pt-safe-14">
      <Seo title={q ? `Search: ${q}` : "Search"} index={false} />
      <h1 className="sr-only">Search</h1>
      <SearchBox autoFocus className="h-tap rounded-r12 md:hidden" />

      {!active ? (
        <Suggestions short={q.length > 0} />
      ) : loading && !shown ? (
        <div className="mt-6">
          <PersonRowSkeleton count={2} announce />
          <PostRowSkeleton count={5} announce={false} />
        </div>
      ) : (
        <div className={cx("mt-5 transition-opacity duration-150", stale && "opacity-60")} aria-busy={stale}>
          <p className="text-13 text-muted" role="status" aria-live="polite">
            {stale ? "Updating…" : hasResults ? `Results for “${q}”` : ""}
          </p>
          {shown?.people.length ? (
            <section className="mt-3">
              <h2 className="mb-1 text-14 font-medium">People</h2>
              {shown.people.map((p) => (
                <PersonRow key={p.handle} p={p} highlight={q} self={p.handle === user?.handle} />
              ))}
            </section>
          ) : null}
          {shown?.posts.length ? (
            // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- delegation only, to remember the query when a result link (keyboard-accessible itself) is opened.
            <section className="mt-5" onClick={() => remember(q)}>
              {shown.people.length ? <h2 className="mb-1 text-14 font-medium">Posts</h2> : null}
              {shown.posts.map((p) => (
                <PostRow key={p.id} p={p} highlight={q} />
              ))}
            </section>
          ) : null}
          {!hasResults && !stale && <EmptyAction title={`Nothing matches “${q}”`} body="Try someone's name, a different word, or fewer words." />}
        </div>
      )}
    </div>
  );
}

function Suggestions({ short }: { short: boolean }) {
  const recent = readRecent();
  const { data } = useQuery<FeedData>("/feed");
  const chip = "press inline-flex h-tap items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-14 hover:bg-surface-subtle md:h-9";
  return (
    <div className="mt-6 flex flex-col gap-7">
      {short && <p className="text-14 text-muted">Keep typing…</p>}
      {recent.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-14 font-medium">Recent</h2>
          <div className="flex flex-wrap gap-2">
            {recent.map((r) => (
              <Link key={r} to={`/search?q=${encodeURIComponent(r)}`} replace className={chip}>
                <Icon name="search" className="size-3.5 text-muted" />
                {r}
              </Link>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="mb-1 text-14 font-medium">Writers to follow</h2>
        {data ? data.people.map((p) => <PersonRow key={p.handle} p={p} />) : <PersonRowSkeleton count={3} />}
      </section>
    </div>
  );
}
