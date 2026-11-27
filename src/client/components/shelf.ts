import { createContext, useContext } from "react";
import type { ArticleCard, ShelfStatus } from "../../shared/types";
import { api, invalidate, patchCache } from "../lib/api";

export const SHELF_LABEL: Record<ShelfStatus, string> = { want: "Want", read: "Read", shelved: "Shelved" };

/** Sign-in and add-publication sheets are opened from anywhere through this context. */
export const UiContext = createContext<{ requireSignIn: () => boolean; openAddPublication: () => void }>({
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
  patchCache((_k, data) => visit(data));
}

export async function setShelf(id: number, status: ShelfStatus | null) {
  patchArticle(id, { myStatus: status });
  try {
    await api(`/articles/${id}/shelf`, { method: "PUT", json: { status } });
  } finally {
    invalidate("/me");
    invalidate("/users");
  }
}

export async function saveRating(id: number, stars: number | null, note: string | null) {
  if (stars == null) {
    patchArticle(id, { myStars: null });
    await api(`/articles/${id}/rating`, { method: "DELETE" });
  } else {
    patchArticle(id, { myStars: stars });
    await api(`/articles/${id}/rating`, { method: "PUT", json: { stars, note } });
  }
  invalidate(`/articles/${id}`);
  invalidate("/discover");
  invalidate("/me");
}
