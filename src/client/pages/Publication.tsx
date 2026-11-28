import { Link, useParams } from "react-router";

import type { ArticleCard, Publication as Pub, PublicationSummary } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, PubMark, PubRow, PubRowSkeleton } from "../components/articles";
import { FollowButton } from "../components/FollowButton";
import { SAMPLE_PUB } from "../components/samples";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { compact, plural } from "../lib/format";
import { EmptyAction } from "../ui/feedback";
import { buttonClass, Sep } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";

const SAMPLE_PUBLICATION: Pub = {
  ...SAMPLE_PUB,
  author: "Sample Writer",
  description: "A typical one or two line description of what this publication covers and who writes it.",
  url: "#",
  articleCount: 20,
  following: false,
  lastPolledAt: null,
};

function PubHeader({ p }: { p: Pub }) {
  return (
    <header className="flex items-start gap-4 max-md:flex-col">
      <PubMark p={p} className="size-16 rounded-[var(--radius-lg)]" />
      <div className="min-w-0 flex-1">
        <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.04em]">{p.name}</h1>
        <p className="mt-1 text-[13.5px] text-muted">
          <Link to={`/c/${encodeURIComponent(p.category)}`} className="hover:text-fg">
            {p.category}
          </Link>
          {p.author && (
            <>
              <Sep />
              {p.author}
            </>
          )}
          <Sep />
          {plural(p.articleCount, "post")}
          <Sep />
          {compact(p.ratingCount)} ratings
        </p>
        {p.description && <p className="mt-3 max-w-[620px] text-[15px] leading-[1.6] text-muted-strong">{p.description}</p>}
      </div>
      <div className="flex gap-2">
        <FollowButton slug={p.slug} following={p.following} size="md" />
        <a href={p.url} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md")}>
          Open on Substack <span aria-hidden="true">↗</span>
        </a>
      </div>
    </header>
  );
}

export function Publication() {
  const { slug } = useParams();
  const { data, loading, error } = useQuery<{ publication: Pub; articles: ArticleCard[] }>(`/publications/${slug}`);
  const p = data?.publication;

  if (error) {
    return (
      <div className="shell pt-12">
        <Seo title="Publication not found" index={false} />
        <EmptyAction
          title="Publication not found"
          action={
            <Link to="/" className={buttonClass("primary", "md")}>
              Back to Discover
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="shell max-w-[calc(820px+var(--gutter)*2)] pt-9 max-md:pt-[max(16px,env(safe-area-inset-top))]">
      {p && <Seo title={p.name} description={p.description ?? undefined} path={`/p/${p.slug}`} index={p.articleCount >= 1} />}
      <MeasuredSkeleton label="Loading publication" announce={false} loading={loading || !p}>
        <PubHeader p={p ?? SAMPLE_PUBLICATION} />
      </MeasuredSkeleton>
      <h2 className="mt-10 mb-1 text-[18px] font-medium tracking-[-0.02em]">Latest posts</h2>
      {loading ? (
        <ArticleRowSkeleton count={6} />
      ) : data?.articles.length ? (
        data.articles.map((a) => <ArticleRow key={a.id} a={a} />)
      ) : (
        <EmptyAction title="No posts yet" body="New posts arrive with the next feed refresh, every 6 hours." />
      )}
    </div>
  );
}

export function Category() {
  const { name = "" } = useParams();
  const { data, loading } = useQuery<{ articles: ArticleCard[]; publications: (PublicationSummary & { ratingCount: number })[] }>(
    `/categories/${encodeURIComponent(name)}`,
  );
  return (
    <div className="shell pt-9 max-md:pt-[max(16px,env(safe-area-inset-top))]">
      <Seo title={`${name} on Substack: top-rated articles`} path={`/c/${encodeURIComponent(name)}`} index={!!data?.publications.length} />
      <h1 className="text-[30px] font-semibold tracking-[-0.04em]">{name}</h1>
      <div className="mt-8 grid gap-12 md:grid-cols-[1fr_300px]">
        <section>
          <h2 className="mb-1 text-[18px] font-medium tracking-[-0.02em]">Latest posts</h2>
          {loading ? <ArticleRowSkeleton count={6} /> : data?.articles.map((a) => <ArticleRow key={a.id} a={a} />)}
        </section>
        <aside>
          <h3 className="mb-2 text-[14px] font-medium">Publications</h3>
          {loading ? (
            <PubRowSkeleton count={5} />
          ) : (
            data?.publications.map((p) => <PubRow key={p.id} p={p} action={<FollowButton slug={p.slug} following={false} />} />)
          )}
        </aside>
      </div>
    </div>
  );
}
