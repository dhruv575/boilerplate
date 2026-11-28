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
import { ArticleRow, ArticleRowSkeleton, RatedRow, RatedRowSkeleton } from "./articles";
import { Badge, FriendButton, useFriendBadge } from "./friends";
import { CompletenessCard, ProfileHeader, profileStats, SignUpCard } from "./profile";
import { SAMPLE_PROFILE } from "./samples";
import { Seo } from "./Seo";
import { useUi } from "./shelf";

const firstName = (n: string) => n.split(/\s+/)[0] || n;

function OwnerActions({ name, handle }: { name: string; handle: string }) {
  const badge = useFriendBadge();
  return (
    <>
      <button type="button" className={buttonClass("primary", "md")} onClick={() => shareLink(`${name} on Stxcks`, `/u/${handle}`)}>
        <Icon name="share" className="size-4" /> Share
      </button>
      <Link to="/account/edit" className={buttonClass("secondary", "md")}>
        Edit
      </Link>
      <Link to="/friends" aria-label={badge ? `Requests, ${badge} new` : "Requests"} className={buttonClass("secondary", "md", "gap-1.5")}>
        Requests <Badge n={badge} />
      </Link>
      <Link to="/account/settings" aria-label="Settings" className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}>
        <Icon name="settings" className="size-5" />
      </Link>
    </>
  );
}

function VisitorActions({ d }: { d: ProfileData }) {
  return (
    <>
      <FriendButton handle={d.user.handle} name={firstName(d.user.name)} state={d.friend} />
      <button
        type="button"
        aria-label="Share profile"
        className={buttonClass("secondary", "md", "aspect-square shrink-0 px-0")}
        onClick={() => shareLink(`${d.user.name} on Stxcks`, `/u/${d.user.handle}`)}
      >
        <Icon name="share" className="size-4" />
      </button>
    </>
  );
}

/** A titled profile section; `more` is an optional "See all" link. */
function Section({ id, title, more, children }: { id: string; title: string; more?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} data-profile-section={id}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-[16px] font-semibold tracking-[-0.02em]">
          {title}
        </h2>
        {more}
      </div>
      <div className="mt-1">{children}</div>
    </section>
  );
}

const SeeAll = ({ to }: { to: string }) => (
  <Link to={to} className="text-[13.5px] text-accent">
    See all
  </Link>
);

const ToDiscover = ({ label, variant }: { label: string; variant: "primary" | "secondary" }) => (
  <Link to="/" className={buttonClass(variant, "md")}>
    {label}
  </Link>
);

/**
 * Owner extras: action row [Share][Edit][Requests][gear], onboarding resume, "Finish your
 * profile", empty-state CTAs, "See all" saved. Visitor extras: Add friend, signed-out
 * sign-up card at the very bottom. Everything else is identical.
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
        <Seo title="Reader not found" index={false} />
        <EmptyAction
          title="Reader not found"
          body="That handle doesn't belong to anyone yet."
          action={<ToDiscover label="Back to Discover" variant="primary" />}
        />
      </div>
    );
  }
  const d = data ?? SAMPLE_PROFILE;
  const name = firstName(d.user.name);
  const resume = owner && me?.onboarding && !me.onboarding.done ? me.onboarding : null;
  return (
    <div className="shell max-w-[calc(720px+var(--gutter)*2)] pt-[max(20px,env(safe-area-inset-top))] pb-10 md:pt-10">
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
          stats={profileStats(d, owner)}
          actions={owner ? <OwnerActions name={d.user.name} handle={d.user.handle} /> : <VisitorActions d={d} />}
        />
      </MeasuredSkeleton>

      <div className="mt-8 flex flex-col gap-8">
        {resume && (
          <section className="flex items-center gap-4 rounded-[var(--radius-lg)] bg-surface p-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-semibold">Finish setting up</h2>
              <p className="text-[13.5px] text-muted">Step {Math.min(resume.step, 4)} of 4: pick topics and follow a few publications.</p>
            </div>
            <Link to="/welcome" className={buttonClass("primary", "sm")}>
              Continue
            </Link>
          </section>
        )}
        <Section id="recent" title="Recent activity" more={d.counts.ratings > d.recent.length && <SeeAll to={`/u/${d.user.handle}/ratings`} />}>
          {!data ? (
            <RatedRowSkeleton count={3} announce={false} />
          ) : data.recent.length ? (
            data.recent.map((a) => <RatedRow key={a.id} a={a} />)
          ) : owner ? (
            <EmptyAction
              title="Nothing rated yet"
              body="Your ratings and notes show up here, for you and anyone who visits your profile."
              action={<ToDiscover label="Rate your first article" variant="primary" />}
            />
          ) : (
            <EmptyAction title={`${name} hasn't rated anything yet`} body="Check back soon, or find something good on Discover." />
          )}
        </Section>
        <Section id="saved" title="Saved for later" more={owner && d.counts.want > d.want.length && <SeeAll to="/me" />}>
          {!data ? (
            <ArticleRowSkeleton count={2} announce={false} />
          ) : data.want.length ? (
            data.want.map((a) => <ArticleRow key={a.id} a={a} action={false} />)
          ) : owner ? (
            <EmptyAction
              title="Save something for later"
              body="Tap Save for later on any article and it waits here."
              action={<ToDiscover label="Find something to read" variant="secondary" />}
            />
          ) : (
            <EmptyAction title="Nothing saved yet" />
          )}
        </Section>
        {owner && me && <CompletenessCard c={me.completeness} counts={me.counts} />}
        {/* Signed-out visitors: the invitation comes after the profile's content, not before it. */}
        {!user && data && (
          <SignUpCard
            title={`Follow what ${name} reads`}
            body="Make your own shelf of Substack articles, rate what you read and see what other readers think."
            onSignUp={() => requireSignIn("Create your account")}
            compactCard
          />
        )}
      </div>
    </div>
  );
}
