import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";

import type { CollectionDetail, PersonCard } from "../../shared/types";
import { useUi } from "../components/actions";
import { BackHeader } from "../components/BackHeader";
import { PersonRow, PersonRowSkeleton, PostRow, PostRowSkeleton } from "../components/posts";
import { ProfileScreen } from "../components/ProfileScreen";
import { Seo } from "../components/Seo";
import { api, invalidate, patchCache, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { EmptyAction } from "../ui/feedback";
import { Avatar, Button, buttonClass, Sep } from "../ui/primitives";
import { TextInput } from "../ui/text-input";
import { notify } from "../ui/Toaster";

/** /u/:handle: the one profile screen (the Me tab renders the same component). */
export function Profile() {
  const { handle = "" } = useParams();
  return <ProfileScreen handle={handle} />;
}

/** /me: your own profile, or the account page (with sign-in) when signed out. */
export function Me() {
  const { user, loading } = useSession();
  if (loading) return null;
  return <Navigate to={user?.handle ? `/u/${user.handle}` : "/account"} replace />;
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

/** /l/:id: a collection. The owner can rename it, delete it and remove posts. */
export function Collection() {
  const { id } = useParams();
  const key = `/collections/${id}`;
  const { data, loading, error } = useQuery<CollectionDetail>(key);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { requireSignIn } = useUi();
  if (error)
    return (
      <div className="shell pt-12">
        <Seo title="Collection not found" index={false} />
        <EmptyAction
          title="Collection not found"
          action={
            <Link to="/" className={buttonClass("primary", "md")}>
              Back to Discover
            </Link>
          }
        />
      </div>
    );

  async function remove(postId: number) {
    const rollback = patchCache((k, d) =>
      k === key
        ? { ...(d as CollectionDetail), items: (d as CollectionDetail).items.filter((p) => p.id !== postId), itemCount: (d as CollectionDetail).itemCount - 1 }
        : d,
    );
    try {
      await api(`/collections/${id}/items/${postId}`, { method: "DELETE" });
      invalidate("/me/collections", { refetch: false });
    } catch {
      rollback();
      notify("Couldn't remove it", "Your change was undone.");
    }
  }

  async function rename(name: string) {
    try {
      await api(key, { method: "PATCH", json: { name } });
      setRenaming(null);
      invalidate(key);
    } catch {
      notify("Couldn't rename the collection");
    }
  }

  return (
    <div className="shell max-w-shell-760 pt-safe-16 pb-12 md:pt-10">
      {data && <Seo title={`${data.name} | ${data.owner.name}`} path={`/l/${data.id}`} index={data.itemCount >= 3} />}
      {renaming != null ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (renaming.trim()) void rename(renaming.trim());
          }}
        >
          <TextInput
            value={renaming}
            maxLength={60}
            aria-label="Collection name"
            onChange={(e) => setRenaming(e.currentTarget.value)}
            className="min-w-0 flex-1"
          />
          <Button type="submit" variant="primary" size="form">
            Save
          </Button>
        </form>
      ) : (
        <h1 className="text-30 leading-110 font-semibold tracking-n040">{data?.name ?? "Collection"}</h1>
      )}
      {data && (
        <p className="mt-2 flex items-center gap-1.5 text-14 text-muted">
          <Avatar name={data.owner.name} src={data.owner.image} size={20} />
          {data.owner.handle ? (
            <Link to={`/u/${data.owner.handle}`} className="hover:text-fg">
              {data.owner.name}
            </Link>
          ) : (
            data.owner.name
          )}
          <Sep />
          {data.itemCount} {data.itemCount === 1 ? "post" : "posts"}
        </p>
      )}
      {data?.isOwner && renaming == null && (
        <div className="mt-4 flex gap-2">
          <Button size="sm" onClick={() => setRenaming(data.name)}>
            Rename
          </Button>
          <Button
            size="sm"
            variant={confirm ? "danger" : "secondary"}
            onClick={async () => {
              if (!confirm) return setConfirm(true);
              if (!requireSignIn()) return;
              try {
                await api(key, { method: "DELETE" });
                invalidate("/");
                history.back();
              } catch {
                notify("Couldn't delete the collection");
              }
            }}
          >
            {confirm ? "Delete for good" : "Delete"}
          </Button>
        </div>
      )}
      <div className="mt-6">
        {loading || !data ? (
          <PostRowSkeleton count={4} />
        ) : data.items.length ? (
          data.items.map((p) => (
            <PostRow
              key={p.id}
              p={p}
              action={
                data.isOwner ? (
                  <Button variant="quiet-danger" size="inline" aria-label={`Remove ${p.title}`} onClick={() => void remove(p.id)}>
                    Remove
                  </Button>
                ) : undefined
              }
            />
          ))
        ) : (
          <EmptyAction title="Nothing here yet" body={data.isOwner ? "Tap Save on any post to add it." : undefined} />
        )}
      </div>
    </div>
  );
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
