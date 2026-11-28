import { useState } from "react";
import { Link, useParams } from "react-router";
import type { PublicationSummary, ShelfStatus, ShelvesData } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, Empty, PubRow, PubRowSkeleton } from "../components/articles";
import { FollowButton } from "../components/FollowButton";
import { ProfileScreen } from "../components/ProfileScreen";
import { Seo } from "../components/Seo";
import { useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { Button, Icon } from "../ui/primitives";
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
  // One query for all shelves: tabs filter locally, counts never refetch on a tab switch.
  const { data, loading } = useQuery<ShelvesData>(user ? "/me/shelves" : null);
  const items = data?.items.filter((a) => a.myStatus === status) ?? [];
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
          { value: "want", label: label("want", "Saved") },
          { value: "read", label: label("read", "Read") },
          { value: "shelved", label: label("shelved", "Shelved") },
        ]}
      />
      <div className="mt-4">
        {loading || sessionLoading ? (
          <ArticleRowSkeleton count={5} />
        ) : items.length ? (
          items.map((a) => <ArticleRow key={a.id} a={a} />)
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

/** /u/:handle: the one profile screen (the Me tab renders the same component). */
export function Profile() {
  const { handle = "" } = useParams();
  return <ProfileScreen handle={handle} />;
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
