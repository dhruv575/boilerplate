import { createAuthClient } from "better-auth/react";
import type { SessionUser } from "../../shared/types";
import { invalidate, useQuery } from "./api";

export const authClient = createAuthClient({ basePath: "/api/auth" });

export interface SessionInfo {
  user: SessionUser | null;
  providers: { github: boolean; google: boolean; email: boolean };
}

/** The app's view of the session, from our own /api/session (includes `handle`). */
export function useSession() {
  const q = useQuery<SessionInfo>("/session");
  return { user: q.data?.user ?? null, providers: q.data?.providers, loading: q.loading };
}

export async function signOut() {
  await authClient.signOut();
  invalidate("/");
}
