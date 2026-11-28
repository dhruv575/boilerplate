import { useEffect } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import type { FriendPerson, FriendsData, UserRatings as UserRatingsData } from "../../shared/types";
import { ArticleRow, ArticleRowSkeleton } from "../components/articles";
import { FriendButton, PersonRow } from "../components/friends";
import { EmptyAction } from "../components/profile";
import { Seo } from "../components/Seo";
import { api, invalidate, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { relativeDate } from "../lib/format";
import { buttonClass, Icon, StarRow } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";

const SAMPLE_PERSON: FriendPerson = { name: "Sample Reader", handle: "reader", image: null, at: 0 };

function Header({ title }: { title: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Back"
        onClick={() => (history.length > 1 ? navigate(-1) : navigate("/account"))}
        className={buttonClass("ghost", "md", "-ml-3 aspect-square px-0")}
      >
        <Icon name="back" className="size-6" />
      </button>
      <h1 className="text-[24px] font-semibold tracking-[-0.03em]">{title}</h1>
    </div>
  );
}

/** /friends: requests inbox (Accept / Decline), your friends, and requests you sent. */
export function Friends() {
  const { user, loading: sessionLoading } = useSession();
  const { data, loading } = useQuery<FriendsData>(user ? "/me/friends" : null);
  const unseen = data?.incoming.some((p) => p.unseen);
  // Opening the inbox clears the badge (once the list is on screen).
  useEffect(() => {
    if (!unseen) return;
    void api("/me/friends/seen", { method: "POST" }).then(() => invalidate("/me/friends/badge"));
  }, [unseen]);
  if (!user && !sessionLoading) return <Navigate to="/account" replace />;
  const d = data ?? { incoming: [{ ...SAMPLE_PERSON, unseen: false }], outgoing: [], friends: [SAMPLE_PERSON, SAMPLE_PERSON] };
  return (
    <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-[max(12px,env(safe-area-inset-top))] pb-10 md:pt-10">
      <Seo title="Friends" index={false} />
      <Header title="Friends" />
      <MeasuredSkeleton label="Loading friends" loading={loading || !data}>
        <section aria-labelledby="req" className="mt-4">
          <h2 id="req" className="text-[13px] text-muted">
            Requests{d.incoming.length ? ` | ${d.incoming.length}` : ""}
          </h2>
          {d.incoming.length ? (
            d.incoming.map((p) => (
              <PersonRow
                key={p.handle}
                p={p}
                sub={`${p.handle ? `@${p.handle} | ` : ""}${relativeDate(p.at)}`}
                right={p.handle && <FriendButton handle={p.handle} name={p.name} state="incoming" compact />}
              />
            ))
          ) : (
            <p className="py-3 text-[14px] text-muted">No requests right now.</p>
          )}
        </section>
        <section aria-labelledby="fr" className="mt-6">
          <h2 id="fr" className="text-[13px] text-muted">
            Your friends{d.friends.length ? ` | ${d.friends.length}` : ""}
          </h2>
          {d.friends.length ? (
            d.friends.map((p, i) => (
              <PersonRow key={p.handle ?? i} p={p} right={p.handle && <FriendButton handle={p.handle} name={p.name} state="friends" compact />} />
            ))
          ) : (
            <EmptyAction
              title="No friends yet"
              body="Find readers in Search or on a profile and tap Add friend. Their ratings show up on Discover and on the articles you open."
              action={
                <Link to="/search" className={buttonClass("primary", "md")}>
                  Find readers
                </Link>
              }
            />
          )}
        </section>
        {d.outgoing.length > 0 && (
          <section aria-labelledby="sent" className="mt-6">
            <h2 id="sent" className="text-[13px] text-muted">
              Sent
            </h2>
            {d.outgoing.map((p) => (
              <PersonRow key={p.handle} p={p} right={p.handle && <FriendButton handle={p.handle} name={p.name} state="outgoing" compact />} />
            ))}
          </section>
        )}
      </MeasuredSkeleton>
    </div>
  );
}

/** /u/:handle/friends: a reader's friends (public list, noindex). */
export function UserFriends() {
  const { handle = "" } = useParams();
  const { data, loading } = useQuery<{ name: string; friends: FriendPerson[] }>(`/users/${handle}/friends`);
  return (
    <div className="shell max-w-[calc(640px+var(--gutter)*2)] pt-[max(12px,env(safe-area-inset-top))] pb-10 md:pt-10">
      <Seo title="Friends" index={false} />
      <Header title={data ? `${data.name}'s friends` : "Friends"} />
      <MeasuredSkeleton label="Loading friends" loading={loading || !data}>
        <div className="mt-3">
          {(data?.friends ?? [SAMPLE_PERSON, SAMPLE_PERSON]).map((p, i) => (
            <PersonRow key={p.handle ?? i} p={p} />
          ))}
          {data && !data.friends.length && <p className="py-3 text-[14px] text-muted">No friends yet.</p>}
        </div>
      </MeasuredSkeleton>
    </div>
  );
}

/** /u/:handle/ratings: everything a reader has rated, with their stars and note (public, noindex). */
export function UserRatings() {
  const { handle = "" } = useParams();
  const { data, loading } = useQuery<UserRatingsData>(`/users/${handle}/ratings`);
  return (
    <div className="shell max-w-[calc(720px+var(--gutter)*2)] pt-[max(12px,env(safe-area-inset-top))] pb-10 md:pt-10">
      <Seo title="Ratings" index={false} />
      <Header title={data ? `${data.name}'s ratings` : "Ratings"} />
      <div className="mt-2">
        {loading || !data ? (
          <ArticleRowSkeleton count={5} label="Loading ratings" />
        ) : data.items.length ? (
          data.items.map((a) => (
            <div key={a.id} className="border-b border-line last:border-b-0 [&>div]:border-b-0">
              <ArticleRow a={a} action={false} />
              <div className="-mt-2.5 flex flex-col gap-1 pb-3.5 pl-[98px] max-md:pl-[78px]">
                <StarRow value={a.theirStars} size="size-3.5" />
                {a.theirNote && <p className="text-[14px] leading-[1.5] text-muted-strong">“{a.theirNote}”</p>}
              </div>
            </div>
          ))
        ) : (
          <p className="py-3 text-[14px] text-muted">No ratings yet.</p>
        )}
      </div>
    </div>
  );
}
