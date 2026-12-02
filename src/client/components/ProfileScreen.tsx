/*
 * The profile. ONE screen renders both the Me tab (/account) and the public profile
 * (/u/:handle): same header, stats, sections and rows for everyone. Owner-only and
 * visitor-only extras are layered in here, never in a second layout.
 */
import type { ReactNode } from "react";
import { Link } from "react-router";

import type { MeProfile, ProfileData } from "../../shared/types";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { shareLink } from "../lib/share";
import { EmptyAction } from "../ui/feedback";
import { buttonClass, Icon } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";
import { useUi } from "./actions";
import { FollowButton } from "./FollowButton";
import { CollectionTile, CollectionTileSkeleton, PostRow, PostRowSkeleton, RatedRow, RatedRowSkeleton } from "./posts";
import { CompletenessCard, ProfileHeader, profileStats, SignUpCard } from "./profile";
import { SAMPLE_PROFILE } from "./samples";
import { Seo } from "./Seo";

const firstName = (n: string) => n.split(/\s+/)[0] || n;

function OwnerActions({ name, handle }: { name: string; handle: string }) {
  return (
    <>
      <Link to="/new" className={buttonClass("primary", "md")}>
        <Icon name="plus" className="size-4" /> New post
      </Link>
      <Link to="/account/edit" className={buttonClass("secondary", "md")}>
        Edit profile
      </Link>
      <button
        type="button"
        aria-label="Share profile"
        className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}
        onClick={() => shareLink(`${name} on Starter`, `/u/${handle}`)}
      >
        <Icon name="share" className="size-4" />
      </button>
      <Link to="/account/settings" aria-label="Settings" className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}>
        <Icon name="settings" className="size-5" />
      </Link>
    </>
  );
}

function VisitorActions({ d }: { d: ProfileData }) {
  return (
    <>
      <FollowButton handle={d.user.handle} following={d.following} size="md" />
      <button
        type="button"
        aria-label="Share profile"
        className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}
        onClick={() => shareLink(`${d.user.name} on Starter`, `/u/${d.user.handle}`)}
      >
        <Icon name="share" className="size-4" />
      </button>
    </>
  );
}

/** A titled profile section. */
function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} data-profile-section={id}>
      <h2 id={`${id}-title`} className="text-16 font-semibold tracking-n020">
        {title}
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}

/**
 * Owner extras: [New post][Edit profile][Share][gear], "Finish your profile", empty-state CTAs.
 * Visitor extras: Follow, signed-out sign-up card at the very bottom. Everything else is identical.
 */
export function ProfileScreen({ handle }: { handle: string }) {
  const { user } = useSession();
  const { requireSignIn } = useUi();
  const { data, loading, error } = useQuery<ProfileData>(`/users/${handle}`);
  const owner = !!data?.isOwner;
  const me = useQuery<MeProfile>(owner ? "/me/profile" : null).data;
  if (error) {
    return (
      <div className="shell pt-12">
        <Seo title="Person not found" index={false} />
        <EmptyAction
          title="Person not found"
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
  const name = firstName(d.user.name);
  return (
    <div className="shell max-w-shell-720 pt-safe-20 pb-10 md:pt-10">
      {data && (
        <Seo
          title={`${data.user.name} (@${data.user.handle})`}
          description={data.user.bio ?? undefined}
          path={`/u/${data.user.handle}`}
          index={data.counts.posts >= 1}
        />
      )}
      <MeasuredSkeleton label="Loading profile" loading={loading || !data}>
        <ProfileHeader
          user={d.user}
          stats={profileStats(d)}
          actions={owner ? <OwnerActions name={d.user.name} handle={d.user.handle} /> : <VisitorActions d={d} />}
        />
      </MeasuredSkeleton>

      <div className="mt-8 flex flex-col gap-8">
        <Section id="posts" title="Posts">
          {!data ? (
            <PostRowSkeleton count={3} announce={false} />
          ) : data.posts.length ? (
            data.posts.map((p) => <PostRow key={p.id} p={p} />)
          ) : owner ? (
            <EmptyAction
              title="No posts yet"
              body="What you share shows up here, for you and anyone who visits your profile."
              action={
                <Link to="/new" className={buttonClass("primary", "md")}>
                  Write your first post
                </Link>
              }
            />
          ) : (
            <EmptyAction title={`${name} hasn't posted yet`} body="Check back soon, or find something good on Discover." />
          )}
        </Section>
        <Section id="collections" title="Collections">
          {!data ? (
            <CollectionTileSkeleton />
          ) : data.collections.length ? (
            <div className="mt-2 grid grid-cols-2 gap-4 md:grid-cols-3">
              {data.collections.map((c) => (
                <CollectionTile key={c.id} c={c} />
              ))}
            </div>
          ) : (
            <EmptyAction title="No collections yet" body={owner ? "Tap Save on any post to start one." : undefined} />
          )}
        </Section>
        <Section id="ratings" title="Recent ratings">
          {!data ? (
            <RatedRowSkeleton count={2} announce={false} />
          ) : data.recent.length ? (
            data.recent.map((p) => <RatedRow key={p.id} p={p} />)
          ) : (
            <EmptyAction title="Nothing rated yet" />
          )}
        </Section>
        {owner && me && <CompletenessCard c={me.completeness} counts={me.counts} />}
        {/* Signed-out visitors: the invitation comes after the profile's content, not before it. */}
        {!user && data && (
          <SignUpCard
            title={`Follow ${name}`}
            body="Make an account to follow people, rate posts and keep the best in collections."
            onSignUp={() => requireSignIn("Create your account")}
            compactCard
          />
        )}
      </div>
    </div>
  );
}
