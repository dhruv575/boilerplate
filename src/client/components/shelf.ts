import { createContext, useContext } from "react";

import type { ArticleCard, ShelvesData } from "../../shared/types";
import { api, invalidate, patchCache, queryClient } from "../lib/api";

/** Sign-in and add-publication sheets are opened from anywhere through this context. */
/**
 * `requireSignIn(reason)` returns true when signed in; otherwise it opens the sign-up sheet
 * with context copy ("Sign up to rate this") and returns false.
 */
export const UiContext = createContext<{ requireSignIn: (reason?: string) => boolean; openAddPublication: () => void }>({
  requireSignIn: () => false,
  openAddPublication: () => {},
});
export const useUi = () => useContext(UiContext);

type Patch = Partial<ArticleCard> | ((o: Record<string, unknown>) => Record<string, unknown>);
function patchArticle(id: number, patch: Patch) {
  const visit = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(visit);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const next: Record<string, unknown> = {};
      for (const k in o) next[k] = visit(o[k]);
      if (o.id === id && "publication" in o) Object.assign(next, typeof patch === "function" ? patch(next) : patch);
      return next;
    }
    return v;
  };
  return patchCache((_k, data) => visit(data));
}

/** A field of the article as any cached response knows it (for optimistic count updates). */
function cachedField<T>(id: number, field: "saved" | "myStars"): T | null {
  let found: T | null | undefined;
  const visit = (v: unknown) => {
    if (found !== undefined || !v || typeof v !== "object") return;
    if (Array.isArray(v)) {
      for (const x of v) visit(x);
      return;
    }
    const o = v as Record<string, unknown>;
    if (o.id === id && "publication" in o && field in o) found = o[field] as T | null;
    else for (const k in o) visit(o[k]);
  };
  for (const [, data] of queryClient.getQueriesData({})) visit(data);
  return found ?? null;
}

/**
 * The article as every view shows it after my rating changes from `before` to `after`:
 * my stars, the community average and count, and the 1..5 distribution (detail view).
 */
function withMyRating(before: number | null, after: number | null) {
  return (o: Record<string, unknown>) => {
    const count = Number(o.ratingCount ?? 0);
    const sum = (Number(o.avg ?? 0) || 0) * count - (before ?? 0) + (after ?? 0);
    const nextCount = count - (before == null ? 0 : 1) + (after == null ? 0 : 1);
    const next: Record<string, unknown> = {
      myStars: after,
      ratingCount: nextCount,
      avg: nextCount ? sum / nextCount : null,
    };
    if (after != null) next.myStatus = o.myStatus === "shelved" ? "shelved" : "read";
    if (Array.isArray(o.distribution)) {
      const d = [...(o.distribution as number[])];
      if (before != null) d[before - 1] = Math.max(0, d[before - 1] - 1);
      if (after != null) d[after - 1] += 1;
      next.distribution = d;
    }
    return next;
  };
}

/**
 * Save for later, a bookmark independent of the reading status (rating marks Read; saved stays).
 * Optimistic: every cached view and the Saved count change now; on failure the exact snapshot
 * is restored and the error rethrown.
 */
export async function setSaved(id: number, saved: boolean) {
  const before = cachedField<boolean>(id, "saved") ?? false;
  const rollbackCounts = patchCache((key, data) => {
    if (key !== "/me/shelves" || before === saved) return data;
    const d = data as ShelvesData;
    return { ...d, counts: { ...d.counts, want: Math.max(0, d.counts.want + (saved ? 1 : -1)) } };
  });
  const rollbackArticle = patchArticle(id, (o) => ({
    saved,
    // A saved-only row disappears when unsaved; saving an unshelved article puts it on Want.
    myStatus: saved ? (o.myStatus ?? "want") : o.myStatus === "want" ? null : o.myStatus,
  }));
  try {
    await api(`/articles/${id}/saved`, { method: "PUT", json: { saved } });
  } catch (err) {
    rollbackArticle();
    rollbackCounts();
    throw err;
  } finally {
    invalidate("/me");
    invalidate("/users");
  }
}

export async function saveRating(id: number, stars: number | null, note: string | null) {
  // Every cached view of this article (Discover lead and rails, detail, lists, shelves, profile)
  // shows the same stars, average and count in this frame. Rating means you read it: the
  // server moves it to Read (unless Shelved); mirrored here.
  const rollback = patchArticle(id, withMyRating(cachedField<number>(id, "myStars"), stars));
  try {
    if (stars == null) await api(`/articles/${id}/rating`, { method: "DELETE" });
    else await api(`/articles/${id}/rating`, { method: "PUT", json: { stars, note } });
  } catch (err) {
    rollback();
    throw err;
  }
  invalidate(`/articles/${id}`);
  invalidate("/discover", { refetch: false }); // no reshuffle under the finger; fresh on next visit
  invalidate("/me");
}
