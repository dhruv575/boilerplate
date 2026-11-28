import { createContext, useContext } from "react";
import type { ArticleCard, ShelfStatus } from "../../shared/types";
import { api, invalidate, patchCache } from "../lib/api";

export const SHELF_LABEL: Record<ShelfStatus, string> = { want: "Want", read: "Read", shelved: "Shelved" };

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

function patchArticle(id: number, patch: Partial<ArticleCard>) {
  const visit = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(visit);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const next: Record<string, unknown> = {};
      for (const k in o) next[k] = visit(o[k]);
      if (o.id === id && "publication" in o) Object.assign(next, patch);
      return next;
    }
    return v;
  };
  return patchCache((_k, data) => visit(data));
}

/** Optimistic: every cached view changes now; on failure the exact snapshot is restored and the error rethrown. */
export async function setShelf(id: number, status: ShelfStatus | null) {
  const rollback = patchArticle(id, { myStatus: status });
  try {
    await api(`/articles/${id}/shelf`, { method: "PUT", json: { status } });
  } catch (err) {
    rollback();
    throw err;
  } finally {
    invalidate("/me");
    invalidate("/users");
  }
}

export async function saveRating(id: number, stars: number | null, note: string | null) {
  // Rating means you read it: the server moves it to Read (unless Shelved); mirror that now.
  const rollback = patchArticle(id, stars == null ? { myStars: null } : { myStars: stars, myStatus: "read" });
  try {
    if (stars == null) await api(`/articles/${id}/rating`, { method: "DELETE" });
    else await api(`/articles/${id}/rating`, { method: "PUT", json: { stars, note } });
  } catch (err) {
    rollback();
    throw err;
  }
  invalidate(`/articles/${id}`);
  invalidate("/discover");
  invalidate("/me");
}
