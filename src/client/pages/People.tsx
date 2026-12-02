import { Link, Navigate, useParams } from "react-router";

import type { MyPosts, PersonCard } from "../../shared/types";
import { BackHeader } from "../components/BackHeader";
import { PersonRow, PersonRowSkeleton, PostRow, PostRowSkeleton } from "../components/posts";
import { ProfileScreen } from "../components/ProfileScreen";
import { Seo } from "../components/Seo";
import { useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { EmptyAction } from "../ui/feedback";
import { buttonClass, Icon } from "../ui/primitives";

/** /u/:handle: the one profile screen (the Me tab renders the same component). */
export function Profile() {
  const { handle = "" } = useParams();
  return <ProfileScreen handle={handle} />;
}

/** /me: everything you wrote, drafts and scheduled posts included. Signed out: the account page (with sign-in). */
export function Me() {
  const { user, loading } = useSession();
  const { data, loading: postsLoading } = useQuery<MyPosts>(user ? "/me/posts" : null);
  if (loading) return null;
  if (!user) return <Navigate to="/account" replace />;
  const sections: { id: keyof MyPosts; title: string; empty: string }[] = [
    { id: "drafts", title: "Drafts", empty: "No drafts. Everything you start and save shows up here." },
    { id: "scheduled", title: "Scheduled", empty: "" },
    { id: "published", title: "Published", empty: "Nothing published yet." },
  ];
  return (
    <div className="shell max-w-shell-760 pt-safe-16 pb-12 md:pt-10">
      <Seo title="Your posts" index={false} />
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-30 leading-110 font-semibold tracking-n040">Your posts</h1>
        <Link to="/new" className={buttonClass("primary", "md")}>
          <Icon name="pen" className="size-4" /> Write
        </Link>
      </div>
      {postsLoading || !data ? (
        <div className="mt-6">
          <PostRowSkeleton count={4} />
        </div>
      ) : (
        sections.map((s) =>
          s.id === "scheduled" && !data.scheduled.length ? null : (
            <section key={s.id} aria-labelledby={`${s.id}-title`} className="mt-8">
              <h2 id={`${s.id}-title`} className="text-16 font-semibold tracking-n020">
                {s.title} <span className="num font-normal text-muted">{data[s.id].length}</span>
              </h2>
              {data[s.id].length ? (
                data[s.id].map((p) => <PostRow key={p.id} p={p} showAuthor={false} to={p.status === "draft" ? `/p/${p.id}/edit` : undefined} />)
              ) : (
                <p className="py-4 text-14 text-muted">{s.empty}</p>
              )}
            </section>
          ),
        )
      )}
    </div>
  );
}

function PeopleList({ which }: { which: "followers" | "following" }) {
  const { handle = "" } = useParams();
  const { user } = useSession();
  const { data, loading, error } = useQuery<{ people: PersonCard[] }>(`/users/${handle}/${which}`);
  const title = which === "followers" ? "Followers" : "Following";
  return (
    <div className="shell max-w-shell-640 pt-safe-16 pb-12 md:pt-10">
      <Seo title={title} index={false} />
      <BackHeader title={`${title} | @${handle}`} fallback={`/u/${handle}`} />
      <div className="mt-4">
        {error ? (
          <EmptyAction title="Person not found" />
        ) : loading || !data ? (
          <PersonRowSkeleton count={4} announce />
        ) : data.people.length ? (
          data.people.map((p) => <PersonRow key={p.handle} p={p} self={p.handle === user?.handle} />)
        ) : (
          <EmptyAction title={which === "followers" ? "No followers yet" : "Not following anyone yet"} />
        )}
      </div>
    </div>
  );
}

export const Followers = () => <PeopleList which="followers" />;
export const Following = () => <PeopleList which="following" />;

export function NotFound() {
  return (
    <div className="shell pt-12">
      <Seo title="Page not found" index={false} />
      <EmptyAction
        title="Page not found"
        action={
          <Link to="/" className={buttonClass("primary", "md")}>
            Back to home
          </Link>
        }
      />
    </div>
  );
}
