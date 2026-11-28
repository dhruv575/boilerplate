import { useState } from "react";
import { Link, useParams } from "react-router";
import type { MeProfile, ProfileData, PublicationSummary, ShelfStatus, ShelvesData } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton, Empty, PubRow, PubRowSkeleton } from "../components/articles";
import { FollowButton } from "../components/FollowButton";
import { FriendButton } from "../components/friends";
import { CompletenessCard, EmptyAction, ProfileHeader, ShareIcon, SignUpCard } from "../components/profile";
import { Seo } from "../components/Seo";
import { useUi } from "../components/shelf";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { shareLink } from "../lib/share";
import { Button, buttonClass, Icon, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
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

export function Profile() {
  const { handle } = useParams();
  const { user } = useSession();
  const { requireSignIn } = useUi();
  const { data, loading, error } = useQuery<ProfileData>(`/users/${handle}`);
  const owner = !!data?.isOwner;
  const me = useQuery<MeProfile>(owner ? "/me/profile" : null).data;
  const [tab, setTab] = useState<"read" | "want">("read");
  if (error) {
    return (
      <div className="shell pt-12">
        <Seo title="Reader not found" index={false} />
        <EmptyAction
          title="Reader not found"
          body="That handle doesn't belong to anyone yet."
          action={
            <Link to="/" className={buttonClass("primary", "md")}>
              Back to Discover
            </Link>
          }
        />
      </div>
    );
  }
  const d = data ?? SAMPLE_PROFILE;
  const list = data ? data[tab] : [];
  const share = () => shareLink(`${d.user.name} on Stxcks`, `/u/${d.user.handle}`);
  return (
    <div className="shell max-w-[calc(820px+var(--gutter)*2)] pt-9 pb-10 max-md:pt-[max(16px,env(safe-area-inset-top))]">
      {data && (
        <Seo
          title={`${data.user.name} (@${data.user.handle})`}
          description={data.user.bio ?? undefined}
          path={`/u/${data.user.handle}`}
          index={data.counts.ratings >= 3}
        />
      )}
      <MeasuredSkeleton label="Loading profile" loading={loading || !data}>
        <ProfileHeader
          user={d.user}
          stats={[
            { label: "read", value: d.counts.read },
            { label: "ratings", value: d.counts.ratings, to: `/u/${d.user.handle}/ratings` },
            { label: "following", value: d.counts.following, to: owner ? "/following" : undefined },
            { label: d.counts.friends === 1 ? "friend" : "friends", value: d.counts.friends, to: owner ? "/friends" : `/u/${d.user.handle}/friends` },
          ]}
          actions={
            owner ? (
              <>
                <Link to="/account/edit" className={buttonClass("secondary", "md")}>
                  Edit profile
                </Link>
                <button type="button" className={buttonClass("primary", "md")} onClick={share}>
                  <ShareIcon /> Share profile
                </button>
              </>
            ) : (
              <>
                <FriendButton handle={d.user.handle} name={firstName(d.user.name)} state={d.friend} />
                <button type="button" aria-label="Share profile" className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")} onClick={share}>
                  <ShareIcon />
                </button>
              </>
            )
          }
        />
      </MeasuredSkeleton>
      {owner && me && (
        <div className="mt-6">
          <CompletenessCard c={me.completeness} counts={me.counts} />
        </div>
      )}
      <PillTabs
        label="Shelf"
        value={tab}
        onChange={setTab}
        className="mt-8"
        options={[
          { value: "read", label: `Read${data ? ` | ${data.counts.read}` : ""}` },
          { value: "want", label: `Saved${data ? ` | ${data.counts.want}` : ""}` },
        ]}
      />
      <div className="mt-2">
        {loading ? (
          <ArticleRowSkeleton count={5} announce={false} />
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
        ) : owner ? (
          <EmptyAction
            title={tab === "read" ? "Rate your first article" : "Save something for later"}
            body={
              tab === "read" ? "Rated articles land on your Read shelf, with your stars and notes." : "Tap Save for later on any article and it waits here."
            }
            action={
              <Link to="/" className={buttonClass("primary", "md")}>
                Find something to read
              </Link>
            }
          />
        ) : (
          <EmptyAction
            title={tab === "read" ? `${firstName(d.user.name)} hasn't rated anything yet` : "Nothing saved yet"}
            body="Check back soon, or find something good on Discover."
            action={
              <Link to="/" className={buttonClass("secondary", "md")}>
                Go to Discover
              </Link>
            }
          />
        )}
      </div>
      {/* Signed-out visitors: the invitation comes after the profile's content, not before it. */}
      {!user && data && (
        <div className="mt-10">
          <SignUpCard
            title={`Follow what ${firstName(data.user.name)} reads`}
            body="Make your own shelf of Substack articles, rate what you read and see what other readers think."
            onSignUp={() => requireSignIn("Create your account")}
            compactCard
          />
        </div>
      )}
    </div>
  );
}

const firstName = (n: string) => n.split(/\s+/)[0] || n;

const SAMPLE_PROFILE: ProfileData = {
  user: { name: "Sample Reader", handle: "reader", image: null, bio: "A short line about what they like to read.", joinedAt: 0 },
  counts: { want: 4, read: 12, shelved: 0, ratings: 8, notes: 3, following: 6, friends: 5 },
  isOwner: false,
  friend: "none",
  read: [],
  want: [],
};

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
