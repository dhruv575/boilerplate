/*
 * App-wide UI context and the optimistic mutations (like, follow).
 * Every mutation patches every cached response now and restores the exact snapshot on failure.
 */
import { createContext, useContext } from "react";

import { api, invalidate, patchCache } from "../lib/api";

/**
 * `requireSignIn(reason)` returns true when signed in; otherwise it opens the sign-up sheet
 * with context copy ("Sign up to like this") and returns false.
 */
export const UiContext = createContext<{ requireSignIn: (reason?: string) => boolean }>({ requireSignIn: () => false });
export const useUi = () => useContext(UiContext);

/** A post card anywhere in a cached response (cards and details). */
const isPost = (o: Record<string, unknown>) => "author" in o && "likeCount" in o;

/** Like or unlike a post: every cached view of it shows the same heart and count in this frame. */
export async function setLike(id: number, liked: boolean) {
  const rollback = patchCache((_k, data) => {
    const visit = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(visit);
      if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        const next: Record<string, unknown> = {};
        for (const k in o) next[k] = visit(o[k]);
        if (o.id === id && isPost(o) && o.liked !== liked) {
          next.liked = liked;
          next.likeCount = Math.max(0, Number(o.likeCount) + (liked ? 1 : -1));
        }
        return next;
      }
      return v;
    };
    return visit(data);
  });
  try {
    await api(`/posts/${id}/like`, { method: liked ? "PUT" : "DELETE" });
  } catch (err) {
    rollback();
    throw err;
  }
  invalidate("/feed", { refetch: false });
  invalidate("/users", { refetch: false });
}

/** Follow or unfollow someone: every cached PersonCard / profile for that handle flips now. */
export async function setFollow(handle: string, following: boolean) {
  const rollback = patchCache((key, data) => {
    const visit = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(visit);
      if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        const next: Record<string, unknown> = {};
        for (const k in o) next[k] = visit(o[k]);
        if (o.handle === handle && "following" in o) next.following = following;
        // A post detail by this author: its "Follow" button.
        if ("followingAuthor" in o && (o.author as { handle?: string } | undefined)?.handle === handle) next.followingAuthor = following;
        return next;
      }
      return v;
    };
    const out = visit(data) as Record<string, unknown>;
    // The profile response keeps `following` at the top level, beside its user.
    if (key === `/users/${handle}` && out && typeof out === "object" && "isOwner" in out) {
      const counts = out.counts as Record<string, number>;
      const was = (data as { following: boolean }).following;
      return { ...out, following, counts: { ...counts, followers: Math.max(0, counts.followers + (following === was ? 0 : following ? 1 : -1)) } };
    }
    return out;
  });
  try {
    await api(`/users/${handle}/follow`, { method: following ? "PUT" : "DELETE" });
  } catch (err) {
    rollback();
    throw err;
  } finally {
    invalidate("/feed", { refetch: false });
  }
}
