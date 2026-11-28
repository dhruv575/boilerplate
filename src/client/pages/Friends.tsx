import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router";

import type { FriendPerson, FriendsData, UserRatings as UserRatingsData } from "../../shared/types";
import { RatedRow, RatedRowSkeleton } from "../components/articles";
import { BackHeader } from "../components/BackHeader";
import { FriendButton, PersonRow } from "../components/friends";
import { Seo } from "../components/Seo";
import { api, invalidate, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { relativeDate } from "../lib/format";
import { EmptyAction } from "../ui/feedback";
import { buttonClass } from "../ui/primitives";
import { MeasuredSkeleton } from "../ui/skeleton";

const SAMPLE_PERSON: FriendPerson = { name: "Sample Reader", handle: "reader", image: null, at: 0 };

/** /friends: requests inbox (Accept / Decline), your friends, and requests you sent. */
export function Friends() {
  const { user, loading: sessionLoading } = useSession();
  const { data, loading } = useQuery<FriendsData>(user ? "/me/friends" : null);
  const unseen = data?.incoming.some((p) => p.unseen);
  // Opening the inbox clears the badge (once the list is on screen).
  useEffect(() => {
    if (!unseen) return;
    // oxlint-disable-next-line stxcks/no-effect-fetch -- a write that syncs "seen" to the server once the inbox is on screen (external system), not a read.
    void api("/me/friends/seen", { method: "POST" }).then(() => invalidate("/me/friends/badge"));
  }, [unseen]);
  if (!user && !sessionLoading) return <Navigate to="/account" replace />;
  const d = data ?? { incoming: [{ ...SAMPLE_PERSON, unseen: false }], outgoing: [], friends: [SAMPLE_PERSON, { ...SAMPLE_PERSON, handle: "reader-2" }] };
  return (
    <div className="shell max-w-shell-640 pt-safe-12 pb-10 md:pt-10">
      <Seo title="Friends" index={false} />
      <BackHeader title="Friends" />
      <MeasuredSkeleton label="Loading friends" loading={loading || !data}>
        <section aria-labelledby="req" className="mt-4">
          <h2 id="req" className="text-13 text-muted">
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
            <p className="py-3 text-14 text-muted">No requests right now.</p>
          )}
        </section>
        <section aria-labelledby="fr" className="mt-6">
          <h2 id="fr" className="text-13 text-muted">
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
            <h2 id="sent" className="text-13 text-muted">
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
    <div className="shell max-w-shell-640 pt-safe-12 pb-10 md:pt-10">
      <Seo title="Friends" index={false} />
      <BackHeader title={data ? `${data.name}'s friends` : "Friends"} />
      <MeasuredSkeleton label="Loading friends" loading={loading || !data}>
        <div className="mt-3">
          {(data?.friends ?? [SAMPLE_PERSON, { ...SAMPLE_PERSON, handle: "reader-2" }]).map((p, i) => (
            <PersonRow key={p.handle ?? i} p={p} />
          ))}
          {data && !data.friends.length && <p className="py-3 text-14 text-muted">No friends yet.</p>}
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
    <div className="shell max-w-shell-720 pt-safe-12 pb-10 md:pt-10">
      <Seo title="Ratings" index={false} />
      <BackHeader title={data ? `${data.name}'s ratings` : "Ratings"} />
      <div className="mt-2">
        {loading || !data ? (
          <RatedRowSkeleton count={5} />
        ) : data.items.length ? (
          data.items.map((a) => <RatedRow key={a.id} a={a} />)
        ) : (
          <p className="py-3 text-14 text-muted">No ratings yet.</p>
        )}
      </div>
    </div>
  );
}
