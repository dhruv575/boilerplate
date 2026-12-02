/*
 * App-wide UI context and the optimistic mutations (rate, follow, collections).
 * Every mutation patches every cached response now and restores the exact snapshot on failure.
 */
import { createContext, useContext } from "react";

import type { MyCollections } from "../../shared/types";
import { api, invalidate, patchCache, queryClient } from "../lib/api";

/**
 * `requireSignIn(reason)` returns true when signed in; otherwise it opens the sign-up sheet
 * with context copy ("Sign up to rate this") and returns false. `openSave(postId)` opens the
 * collections sheet for a post.
 */
export const UiContext = createContext<{ requireSignIn: (reason?: string) => boolean; openSave: (postId: number, title: string) => void }>({
  requireSignIn: () => false,
  openSave: () => {},
});
export const useUi = () => useContext(UiContext);

/** A post card anywhere in a cached response (cards, details, rated cards). */
const isPost = (o: Record<string, unknown>) => "author" in o && "ratingCount" in o;

type Patch = (o: Record<string, unknown>) => Record<string, unknown>;
function patchPost(id: number, patch: Patch) {
  const visit = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(visit);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const next: Record<string, unknown> = {};
      for (const k in o) next[k] = visit(o[k]);
      if (o.id === id && isPost(o)) Object.assign(next, patch(next));
      return next;
    }
    return v;
  };
  return patchCache((_k, data) => visit(data));
}

/** The viewer's current stars on a post, as any cached response knows them. */
function cachedStars(id: number): number | null {
  let found: number | null | undefined;
  const visit = (v: unknown) => {
    if (found !== undefined || !v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const x of v) visit(x);
      return;
    }
    const o = v as Record<string, unknown>;
    if (o.id === id && isPost(o) && "myStars" in o) found = o.myStars as number | null;
    else for (const k in o) visit(o[k]);
  };
  for (const [, data] of queryClient.getQueriesData({})) visit(data);
  return found ?? null;
}

/** The post as every view shows it after my rating changes from `before` to `after`. */
function withMyRating(before: number | null, after: number | null): Patch {
  return (o) => {
    const count = Number(o.ratingCount ?? 0);
    const sum = (Number(o.avg ?? 0) || 0) * count - (before ?? 0) + (after ?? 0);
    const nextCount = count - (before == null ? 0 : 1) + (after == null ? 0 : 1);
    const next: Record<string, unknown> = { myStars: after, ratingCount: nextCount, avg: nextCount ? sum / nextCount : null };
    if (Array.isArray(o.distribution)) {
      const d = [...(o.distribution as number[])];
      if (before != null) d[before - 1] = Math.max(0, d[before - 1] - 1);
      if (after != null) d[after - 1] += 1;
      next.distribution = d;
    }
    return next;
  };
}

export async function saveRating(id: number, stars: number | null, note: string | null) {
  // Every cached view of this post shows the same stars, average and count in this frame.
  const rollback = patchPost(id, withMyRating(cachedStars(id), stars));
  try {
    if (stars == null) await api(`/posts/${id}/rating`, { method: "DELETE" });
    else await api(`/posts/${id}/rating`, { method: "PUT", json: { stars, note } });
  } catch (err) {
    rollback();
    throw err;
  }
  invalidate(`/posts/${id}`);
  invalidate("/feed", { refetch: false }); // no reshuffle under the finger; fresh on next visit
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

/** Add or remove a post from one of my collections (optimistic over /me/collections?post=). */
export async function setInCollection(collectionId: number, postId: number, inside: boolean) {
  const key = `/me/collections?post=${postId}`;
  const rollback = patchCache((k, data) => {
    if (k !== key) return data;
    const d = data as MyCollections;
    return {
      collections: d.collections.map((c) =>
        c.id === collectionId && c.hasPost !== inside ? { ...c, hasPost: inside, itemCount: Math.max(0, c.itemCount + (inside ? 1 : -1)) } : c,
      ),
    };
  });
  try {
    await api(`/collections/${collectionId}/items/${postId}`, { method: inside ? "PUT" : "DELETE" });
  } catch (err) {
    rollback();
    throw err;
  } finally {
    invalidate("/collections", { refetch: false });
    invalidate("/users", { refetch: false });
  }
}

export async function createCollection(name: string, postId?: number) {
  const res = await api<{ id: number }>("/collections", { method: "POST", json: { name, postId } });
  invalidate("/me/collections");
  invalidate("/users", { refetch: false });
  return res.id;
}
