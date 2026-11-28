import { useState } from "react";
import { Seo } from "../components/Seo";
import { Link, useParams } from "react-router";
import type { ProfileData, PublicationSummary, ShelfStatus, ShelvesData } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, Empty, PubRow, PubRowSkeleton } from "../components/articles";
import { MeasuredSkeleton } from "../ui/skeleton";
import { FollowButton } from "../components/FollowButton";
import { useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { signOut, useSession } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { Avatar, Button, Icon, StarRow } from "../ui/primitives";
import { PillTabs } from "../ui/tabs";

function SignedOut({ what }: { what: string }) {
  const { requireSignIn } = useUi();
  return (
    <div className="shell pt-12">
      <Empty title={`Sign in to see your ${what}`}>
        <Button variant="primary" className="mt-4" onClick={() => requireSignIn()}>
          Sign in
        </Button>
      </Empty>
    </div>
  );
}

export function Shelves() {
  const { user, loading: sessionLoading } = useSession();
  const [status, setStatus] = useState<ShelfStatus>("want");
  const { data, loading } = useQuery<ShelvesData>(user ? `/me/shelves?status=${status}` : null);
  if (!sessionLoading && !user) return <SignedOut what="shelves" />;
  const label = (s: ShelfStatus, name: string) => `${name}${data ? ` ${data.counts[s]}` : ""}`;
  return (
    <div className="shell max-w-[calc(820px+var(--gutter)*2)] pt-9 max-md:pt-[max(16px,env(safe-area-inset-top))]">
      <Seo title="Your shelves" index={false} />
      <h1 className="text-[30px] font-semibold tracking-[-0.04em]">Shelves</h1>
      <PillTabs
        label="Shelf"
        value={status}
        onChange={setStatus}
        className="mt-5"
        options={[
          { value: "want", label: label("want", "Want") },
          { value: "read", label: label("read", "Read") },
          { value: "shelved", label: label("shelved", "Shelved") },
        ]}
      />
      <div className="mt-4">
        {loading || sessionLoading ? (
          <ArticleRowSkeleton count={5} />
        ) : data?.items.length ? (
          data.items.map((a) => <ArticleRow key={a.id} a={a} />)
        ) : (
          <Empty title="Nothing here yet">
            <Link to="/" className="text-accent">
              Find something to read
            </Link>
          </Empty>
        )}
      </div>
    </div>
  );
}

export function Following() {
  const { user, loading: sessionLoading } = useSession();
  const { openAddPublication } = useUi();
  const { data, loading } = useQuery<{ publications: PublicationSummary[] }>(user ? "/me/following" : null);
  if (!sessionLoading && !user) return <SignedOut what="follows" />;
  return (
    <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-9">
      <Seo title="Following" index={false} />
      <div className="flex items-center justify-between">
        <h1 className="text-[30px] font-semibold tracking-[-0.04em]">Following</h1>
        <Button onClick={openAddPublication}>
          <Icon name="plus" className="size-4" /> Add by URL
        </Button>
      </div>
      <div className="mt-5">
        {loading || sessionLoading ? (
          <PubRowSkeleton count={5} announce />
        ) : data?.publications.length ? (
          data.publications.map((p) => <PubRow key={p.id} p={p} action={<FollowButton slug={p.slug} following />} />)
        ) : (
          <Empty title="You don't follow anyone yet">Follow publications from Discover to fill this list.</Empty>
        )}
      </div>
    </div>
  );
}

export function Profile() {
  const { handle } = useParams();
  const { data, loading, error } = useQuery<ProfileData>(`/users/${handle}`);
  const [tab, setTab] = useState<"read" | "want">("read");
  if (error) {
    return (
      <div className="shell pt-12">
        <Seo title="Reader not found" index={false} />
        <Empty title="Reader not found" />
      </div>
    );
  }
  const list = data ? data[tab] : [];
  return (
    <div className="shell max-w-[calc(820px+var(--gutter)*2)] pt-9 max-md:pt-[max(16px,env(safe-area-inset-top))]">
      {data && <Seo title={`${data.user.name} (@${data.user.handle})`} path={`/u/${data.user.handle}`} index={data.counts.ratings >= 3} />}
      <MeasuredSkeleton label="Loading profile" announce={false} loading={loading || !data}>
        <header className="flex items-center gap-4">
          <Avatar name={data?.user.name ?? "Sample Reader"} src={data?.user.image} size={64} />
          <div>
            <h1 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.04em]">{data?.user.name ?? "Sample Reader"}</h1>
            <p className="num mt-1 text-[13.5px] text-muted">
              @{data?.user.handle ?? "reader"} · {data?.counts.read ?? 12} read · {data?.counts.ratings ?? 8} ratings
            </p>
          </div>
        </header>
      </MeasuredSkeleton>
      <PillTabs
        label="Shelf"
        value={tab}
        onChange={setTab}
        className="mt-7"
        options={[
          { value: "read", label: "Read" },
          { value: "want", label: "Want to read" },
        ]}
      />
      <div className="mt-4">
        {loading ? (
          <ArticleRowSkeleton count={5} />
        ) : list.length ? (
          list.map((a) => (
            <div key={a.id} className="relative">
              <ArticleRow a={a} action={false} />
              {tab === "read" && a.myStars != null && (
                <span className="absolute top-4 right-0 max-md:hidden">
                  <StarRow value={a.myStars} size="size-3" />
                </span>
              )}
            </div>
          ))
        ) : (
          <Empty title="This shelf is empty" />
        )}
      </div>
    </div>
  );
}

/** Mobile "Me" tab when signed out, plus theme and sign-out controls. */
export function Account() {
  const { user } = useSession();
  const { requireSignIn, openAddPublication } = useUi();
  const theme = useTheme();
  return (
    <div className="shell pt-[max(16px,env(safe-area-inset-top))] md:pt-9">
      <Seo title="Account" index={false} />
      <h1 className="text-[30px] font-semibold tracking-[-0.04em]">{user ? user.name : "Me"}</h1>
      <div className="mt-6 flex flex-col divide-y divide-line border-y border-line text-[15px]">
        {user ? (
          <>
            {user.handle && (
              <Link to={`/u/${user.handle}`} className="flex min-h-[48px] items-center">
                Public profile
              </Link>
            )}
            <Link to="/following" className="flex min-h-[48px] items-center">
              Following
            </Link>
            <button type="button" onClick={openAddPublication} className="flex min-h-[48px] items-center text-left">
              Add a publication by URL
            </button>
            <button type="button" onClick={() => void signOut()} className="flex min-h-[48px] items-center text-left">
              Sign out
            </button>
          </>
        ) : (
          <button type="button" onClick={() => requireSignIn()} className="flex min-h-[48px] items-center text-left">
            Sign in
          </button>
        )}
        <button type="button" onClick={theme.toggle} className="flex min-h-[48px] items-center text-left">
          {theme.resolved === "dark" ? "Use light theme" : "Use dark theme"}
        </button>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="shell pt-12">
      <Seo title="Page not found" index={false} />
      <Empty title="Page not found">
        <Link to="/" className="text-accent">
          Back to Discover
        </Link>
      </Empty>
    </div>
  );
}
