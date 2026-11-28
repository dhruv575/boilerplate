import type { SessionUser } from "../../shared/types";
import { invalidate, useQuery } from "./api";

/**
 * Better Auth's client is only needed when someone signs in or out, so it loads on
 * demand instead of shipping in the main bundle.
 */
let client: Promise<ReturnType<typeof import("better-auth/react").createAuthClient>> | null = null;
export function getAuthClient() {
  client ??= import("better-auth/react").then((m) => m.createAuthClient({ basePath: "/api/auth" }));
  return client;
}

export interface SessionInfo {
  user: SessionUser | null;
  providers: { github: boolean; email: boolean };
}

export function useAuthConfig() {
  return useQuery<{ providers: SessionInfo["providers"] }>("/config").data?.providers;
}

/** The app's view of the session, from our own /api/session (includes `handle`). */
export function useSession() {
  const q = useQuery<SessionInfo>("/session");
  return { user: q.data?.user ?? null, providers: q.data?.providers, loading: q.loading };
}

export async function signOut() {
  await (await getAuthClient()).signOut();
  invalidate("/");
}
