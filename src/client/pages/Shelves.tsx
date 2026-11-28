import { useState } from "react";
import { Link, useParams } from "react-router";

import type { PublicationSummary, ShelfStatus, ShelvesData } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, PubRow, PubRowSkeleton } from "../components/articles";
import { FollowButton } from "../components/FollowButton";
import { ProfileScreen } from "../components/ProfileScreen";
import { Seo } from "../components/Seo";
import { useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { EmptyAction } from "../ui/feedback";
import { Button, buttonClass, Icon } from "../ui/primitives";
import { PillTabs } from "../ui/tabs";

function SignedOut({ what }: { what: string }) {
  const { requireSignIn } = useUi();
  return (
    <div className="shell pt-12">
      <EmptyAction
        title={`Sign in to see your ${what}`}
        action={
          <Button variant="primary" onClick={() => requireSignIn()}>
            Sign in
          </Button>
        }
      />
    </div>
  );
}

export function Shelves() {
  const { user, loading: sessionLoading } = useSession();
  const [status, setStatus] = useState<ShelfStatus>("want");
  // One query for all shelves: tabs filter locally, counts never refetch on a tab switch.
  const { data, loading } = useQuery<ShelvesData>(user ? "/me/shelves" : null);
  const items = data?.items.filter((a) => (status === "want" ? a.saved : a.myStatus === status)) ?? [];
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
          <EmptyAction
            title="Nothing here yet"
            action={
              <Link to="/" className={buttonClass("primary", "md")}>
                Find something to read
              </Link>
            }
          />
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
          <EmptyAction
            title="You don't follow anyone yet"
            body="Follow publications and their new posts land in your feed."
            action={
              <Link to="/" className={buttonClass("primary", "md")}>
                Find publications
              </Link>
            }
          />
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
      <EmptyAction
        title="Page not found"
        action={
          <Link to="/" className={buttonClass("primary", "md")}>
            Back to Discover
          </Link>
        }
      />
    </div>
  );
}
