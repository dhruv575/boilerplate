import { useSearchParams } from "react-router";
import { Seo } from "../components/Seo";
import type { SearchResults } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, Empty, PubRow } from "../components/articles";
import { SearchBox } from "../components/Layout";
import { useQuery } from "../lib/api";

export function Search() {
  const [params] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const { data, loading } = useQuery<SearchResults>(q ? `/search?q=${encodeURIComponent(q)}` : null);

  return (
    <div className="shell max-w-[calc(760px+var(--gutter)*2)] pt-9 max-md:pt-[max(14px,env(safe-area-inset-top))]">
      <Seo title="Search" index={false} />
      <SearchBox className="h-[42px] rounded-[12px] md:hidden" />
      {!q ? (
        <p className="mt-8 text-[15px] text-muted">Search by title, writer or publication.</p>
      ) : (
        <>
          <h1 className="mt-6 text-[24px] font-semibold tracking-[-0.03em] md:mt-0">Results for “{q}”</h1>
          {loading ? (
            <div className="mt-4">
              <ArticleRowSkeleton count={6} />
            </div>
          ) : (
            <>
              {data?.publications.length ? (
                <section className="mt-6">
                  <h2 className="mb-2 text-[14px] font-medium">Publications</h2>
                  {data.publications.map((p) => (
                    <PubRow key={p.id} p={p} />
                  ))}
                </section>
              ) : null}
              <section className="mt-6">
                {data?.publications.length ? <h2 className="mb-1 text-[14px] font-medium">Articles</h2> : null}
                {data?.articles.length ? (
                  data.articles.map((a) => <ArticleRow key={a.id} a={a} />)
                ) : (
                  <Empty title="No articles match">Try a writer's name or fewer words.</Empty>
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
