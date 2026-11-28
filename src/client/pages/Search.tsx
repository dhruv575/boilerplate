/*
 * Live search. The box (Layout SearchBox) writes ?q= after 180ms; this page reads it.
 * Previous results stay on screen (dimmed) while the next query loads, stale requests
 * are aborted by the query cache, matches are highlighted. Empty: recent searches and
 * popular publications/categories.
 */
import { Link, useSearchParams } from "react-router";

import type { DiscoverData, SearchResults } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, PubRow, PubRowSkeleton } from "../components/articles";
import { FriendButton, PersonRow } from "../components/friends";
import { SearchBox } from "../components/Layout";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { EmptyAction } from "../ui/feedback";
import { cx, Icon } from "../ui/primitives";

const MIN = 2;
const RECENT_KEY = "stxcks-recent-searches";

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
  const hasResults = !!shown && (shown.articles.length > 0 || shown.publications.length > 0 || (shown.people?.length ?? 0) > 0);

  return (
    <div className="shell max-w-[calc(760px+var(--gutter)*2)] pt-9 pb-10 max-md:pt-[max(14px,env(safe-area-inset-top))]">
      <Seo title={q ? `Search: ${q}` : "Search"} index={false} />
      <h1 className="sr-only">Search</h1>
      <SearchBox autoFocus className="h-[44px] rounded-[12px] md:hidden" />

      {!active ? (
        <Suggestions short={q.length > 0} />
      ) : loading && !shown ? (
        <div className="mt-6">
          <PubRowSkeleton count={2} announce />
          <ArticleRowSkeleton count={5} announce={false} />
        </div>
      ) : (
        <div className={cx("mt-5 transition-opacity duration-150", stale && "opacity-60")} aria-busy={stale}>
          <p className="text-[13px] text-muted" role="status" aria-live="polite">
            {stale ? "Updating…" : hasResults ? `Results for “${q}”` : ""}
          </p>
          {shown?.people?.length ? (
            <section className="mt-3">
              <h2 className="mb-1 text-[14px] font-medium">People</h2>
              {shown.people.map((p) => (
                <PersonRow key={p.handle} p={p} right={<FriendButton handle={p.handle} name={p.name.split(/\s+/)[0]} state={p.friend} compact />} />
              ))}
            </section>
          ) : null}
          {shown?.publications.length ? (
            <section className="mt-3">
              <h2 className="mb-1 text-[14px] font-medium">Publications</h2>
              {shown.publications.map((p) => (
                <PubRow key={p.id} p={p} highlight={q} />
              ))}
            </section>
          ) : null}
          {shown?.articles.length ? (
            // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- delegation only, to remember the query when a result link (keyboard-accessible itself) is opened.
            <section className="mt-5" onClick={() => remember(q)}>
              {shown.publications.length ? <h2 className="mb-1 text-[14px] font-medium">Articles</h2> : null}
              {shown.articles.map((a) => (
                <ArticleRow key={a.id} a={a} highlight={q} />
              ))}
            </section>
          ) : null}
          {!hasResults && !stale && <EmptyAction title={`Nothing matches “${q}”`} body="Try a writer's name, a publication, or fewer words." />}
        </div>
      )}
    </div>
  );
}

function Suggestions({ short }: { short: boolean }) {
  const recent = readRecent();
  const { data } = useQuery<DiscoverData>("/discover");
  const chip = "press inline-flex h-11 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[14px] hover:bg-surface-subtle md:h-9";
  return (
    <div className="mt-6 flex flex-col gap-7">
      {short && <p className="text-[14px] text-muted">Keep typing…</p>}
      {recent.length > 0 && (
        <section>
          <h2 className="mb-2.5 text-[14px] font-medium">Recent</h2>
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
        <h2 className="mb-2.5 text-[14px] font-medium">Browse by category</h2>
        <div className="flex flex-wrap gap-2">
          {(data?.categories ?? []).map((c) => (
            <Link key={c.name} to={`/c/${encodeURIComponent(c.name)}`} className={chip}>
              {c.name}
            </Link>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-1 text-[14px] font-medium">Popular publications</h2>
        {data ? data.suggestions.map((p) => <PubRow key={p.id} p={p} />) : <PubRowSkeleton count={3} />}
      </section>
    </div>
  );
}
