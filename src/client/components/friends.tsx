import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import type { FriendPerson, FriendState } from "../../shared/types";
import { ApiError, api, invalidate, patchCache, useQuery } from "../lib/api";
import { useSession } from "../lib/auth";
import { Avatar, Button, cx } from "../ui/primitives";
import { notify } from "../ui/Toaster";
import { useUi } from "./shelf";

/**
 * Friends (Cosign's connect flow): Add friend -> Requested -> Friends. Incoming requests show
 * Accept / Decline. Every action is optimistic: the button and every cached view change in the
 * same frame, and roll back exactly if the server says no.
 */

type Action = "send" | "accept" | "remove";

/** Patch every cached place this reader's relation shows (profile, search people), plus counts. */
function patchRelation(handle: string, next: FriendState) {
  return patchCache((key, data) => {
    if (key === `/users/${handle}` && data && typeof data === "object") {
      const d = data as { friend: FriendState; counts: { friends: number } };
      const delta = (next === "friends" ? 1 : 0) - (d.friend === "friends" ? 1 : 0);
      return { ...d, friend: next, counts: { ...d.counts, friends: Math.max(0, d.counts.friends + delta) } };
    }
    if (key.startsWith("/search?") && data && typeof data === "object" && "people" in (data as object)) {
      const d = data as { people: { handle: string; friend: FriendState }[] };
      return { ...d, people: d.people.map((p) => (p.handle === handle ? { ...p, friend: next } : p)) };
    }
    if (key === "/me/friends" && data && typeof data === "object") {
      const d = data as { incoming: FriendPerson[]; outgoing: FriendPerson[]; friends: FriendPerson[] };
      const person = [...d.incoming, ...d.outgoing, ...d.friends].find((p) => p.handle === handle);
      const without = (l: FriendPerson[]) => l.filter((p) => p.handle !== handle);
      const base = { incoming: without(d.incoming), outgoing: without(d.outgoing), friends: without(d.friends) };
      if (person && next === "friends") base.friends = [...base.friends, { ...person, at: Date.now() }].sort((a, b) => a.name.localeCompare(b.name));
      if (person && next === "outgoing") base.outgoing = [person, ...base.outgoing];
      return base;
    }
    if (key === "/me/friends/badge" && data && typeof data === "object") {
      return data; // cleared by markSeen; accept/decline of a seen request doesn't change it
    }
    return data;
  });
}

export async function changeFriend(handle: string, current: FriendState, action: Action): Promise<FriendState> {
  const next: FriendState = action === "remove" ? "none" : action === "accept" || current === "incoming" ? "friends" : "outgoing";
  const rollback = patchRelation(handle, next);
  try {
    const path = `/users/${handle}/friend${action === "accept" ? "/accept" : ""}`;
    const res = await api<{ state: FriendState }>(path, { method: action === "remove" ? "DELETE" : "POST" });
    if (res.state !== next) patchRelation(handle, res.state);
    return res.state;
  } catch (err) {
    rollback();
    throw err;
  } finally {
    // Friends-dependent views (Discover strip, article "Rated by your friends") refresh next visit.
    invalidate("/discover", { refetch: false });
    invalidate("/articles", { refetch: false });
    invalidate("/me/friends/badge");
  }
}

const failed = (err: unknown) => notify(err instanceof ApiError && err.status === 429 ? err.message : "Couldn't update. Try again.");

/**
 * The relation button. `compact` for inline rows (search). Removing a friend takes a second
 * tap ("Remove friend?") instead of a dialog.
 */
export function FriendButton({ handle, name, state, compact = false }: { handle: string; name: string; state: FriendState; compact?: boolean }) {
  const { requireSignIn } = useUi();
  const [confirm, setConfirm] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (state === "self") return null;
  const size = compact ? "sm" : "md";
  const run = (action: Action) => {
    if (!requireSignIn(`Sign up to add ${name} as a friend`)) return;
    setConfirm(false);
    changeFriend(handle, state, action).catch(failed);
  };
  if (state === "incoming") {
    return (
      <span className={cx("flex gap-2", compact ? "" : "max-md:flex-1 max-md:[&>*]:flex-1")}>
        <Button size={size} variant="primary" onClick={() => run("accept")}>
          Accept
        </Button>
        <Button size={size} variant="secondary" onClick={() => run("remove")} aria-label={`Decline ${name}'s request`}>
          Decline
        </Button>
      </span>
    );
  }
  if (state === "friends") {
    return (
      <Button
        size={size}
        variant="secondary"
        className={cx(confirm && "text-danger")}
        aria-pressed={!confirm}
        onClick={() => {
          if (confirm) return run("remove");
          setConfirm(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setConfirm(false), 3000);
        }}
      >
        {confirm ? "Remove friend?" : "Friends ✓"}
      </Button>
    );
  }
  if (state === "outgoing") {
    return (
      <Button size={size} variant="secondary" aria-pressed onClick={() => run("remove")} aria-label={`Requested. Cancel request to ${name}`}>
        Requested
      </Button>
    );
  }
  return (
    <Button size={size} variant="primary" onClick={() => run("send")}>
      Add friend
    </Button>
  );
}

/** Unseen incoming requests (tab badge). Polls gently; one index range on the server. */
export function useFriendBadge() {
  const { user } = useSession();
  const { data } = useQuery<{ unseen: number }>(user ? "/me/friends/badge" : null);
  return data?.unseen ?? 0;
}

export function Badge({ n, className }: { n: number; className?: string }) {
  if (!n) return null;
  return (
    <span
      className={cx(
        "num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] leading-none font-semibold text-white",
        className,
      )}
    >
      {n > 9 ? "9+" : n}
      <span className="sr-only"> new friend {n === 1 ? "request" : "requests"}</span>
    </span>
  );
}

export function PersonRow({ p, right, sub }: { p: { name: string; handle: string | null; image: string | null }; right?: React.ReactNode; sub?: string }) {
  const inner = (
    <>
      <Avatar name={p.name} src={p.image} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{p.name}</span>
        <span className="block truncate text-[13px] text-muted">{sub ?? (p.handle ? `@${p.handle}` : "")}</span>
      </span>
    </>
  );
  return (
    <div className="flex min-h-[64px] items-center gap-3 border-b border-line py-2.5 last:border-b-0">
      {p.handle ? (
        <Link to={`/u/${p.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
          {inner}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-3">{inner}</span>
      )}
      {right}
    </div>
  );
}
