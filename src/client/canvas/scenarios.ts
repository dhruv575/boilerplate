/*
 * Every screen and state on the design canvas board (dev only). Each scenario renders one real
 * route in a phone (390x844) and a desktop (1280x800) frame. Add a scenario here when you add a
 * screen or a state; `fixture` names a scenario in fixtures.ts, `sheet` opens a sheet
 * (fixture-mode.ts SHEETS).
 */
import type { FixtureName } from "./fixtures";

export interface Scenario {
  id: string;
  label: string;
  path: string;
  fixture: FixtureName;
  sheet?: string;
  /** Screens that exist to show an error: their console errors are expected. */
  expectErrors?: boolean;
}
export interface Section {
  id: string;
  title: string;
  scenarios: Scenario[];
}

export const DEVICES = {
  phone: { label: "Phone", width: 390, height: 844 },
  desktop: { label: "Desktop", width: 1280, height: 800 },
} as const;
export type Device = keyof typeof DEVICES;

export const SECTIONS: Section[] = [
  {
    id: "discover",
    title: "Discover",
    scenarios: [
      { id: "discover-out", label: "Signed out", path: "/", fixture: "signed-out" },
      { id: "discover-in", label: "Signed in", path: "/", fixture: "signed-in" },
      { id: "discover-new", label: "New user (follows no one)", path: "/", fixture: "new-user" },
    ],
  },
  {
    id: "search",
    title: "Search",
    scenarios: [
      { id: "search-empty", label: "Empty", path: "/search", fixture: "signed-in" },
      { id: "search-results", label: "Results", path: "/search?q=map", fixture: "signed-in" },
      { id: "search-none", label: "No results", path: "/search?q=zzzz", fixture: "no-results" },
    ],
  },
  {
    id: "post",
    title: "Post",
    scenarios: [
      { id: "post-unrated", label: "Unrated", path: "/p/1", fixture: "signed-in" },
      { id: "post-rated", label: "Rated", path: "/p/1", fixture: "rated" },
      { id: "post-noimage", label: "No image", path: "/p/2", fixture: "signed-in" },
      { id: "post-out", label: "Signed out", path: "/p/1", fixture: "signed-out" },
      { id: "rate-sheet", label: "Rating sheet", path: "/p/1", fixture: "signed-in", sheet: "rate" },
      { id: "note-sheet", label: "Note sheet", path: "/p/1", fixture: "signed-in", sheet: "note" },
      { id: "save-sheet", label: "Save to a collection", path: "/p/1", fixture: "signed-in", sheet: "save" },
    ],
  },
  {
    id: "compose",
    title: "Compose",
    scenarios: [
      { id: "compose-new", label: "New post", path: "/new", fixture: "signed-in" },
      { id: "compose-out", label: "New post, signed out", path: "/new", fixture: "signed-out" },
    ],
  },
  {
    id: "profile",
    title: "Profile",
    scenarios: [
      { id: "profile-owner", label: "Owner (Me tab)", path: "/account", fixture: "signed-in" },
      { id: "profile-visitor", label: "Visitor", path: "/u/maya", fixture: "signed-out" },
      { id: "profile-new", label: "Owner, new user", path: "/account", fixture: "new-user" },
      { id: "followers", label: "Followers", path: "/u/maya/followers", fixture: "signed-in" },
    ],
  },
  {
    id: "collection",
    title: "Collection",
    scenarios: [
      { id: "collection-owner", label: "Owner", path: "/l/1", fixture: "signed-in" },
      { id: "collection-visitor", label: "Visitor", path: "/l/1", fixture: "signed-out" },
    ],
  },
  {
    id: "account",
    title: "Account",
    scenarios: [
      { id: "settings", label: "Settings", path: "/account/settings", fixture: "signed-in" },
      { id: "edit-profile", label: "Edit profile", path: "/account/edit", fixture: "signed-in" },
    ],
  },
  {
    id: "auth",
    title: "Sign in",
    scenarios: [
      { id: "signed-out-me", label: "Me, signed out", path: "/account", fixture: "signed-out" },
      { id: "signin-sheet", label: "Sign-in sheet", path: "/account", fixture: "signed-out", sheet: "signin" },
    ],
  },
  {
    id: "loading",
    title: "Loading skeletons",
    scenarios: [
      { id: "loading-discover", label: "Discover", path: "/", fixture: "loading" },
      { id: "loading-post", label: "Post", path: "/p/1", fixture: "loading" },
      { id: "loading-profile", label: "Profile", path: "/u/maya", fixture: "loading" },
      { id: "loading-search", label: "Search", path: "/search?q=map", fixture: "loading" },
      { id: "loading-collection", label: "Collection", path: "/l/1", fixture: "loading" },
    ],
  },
  {
    id: "errors",
    title: "Errors and edge screens",
    scenarios: [
      { id: "api-error", label: "API error (post)", path: "/p/1", fixture: "error" },
      { id: "route-error", label: "Route error", path: "/canvas/fail", fixture: "signed-in", expectErrors: true },
      { id: "not-found", label: "404", path: "/no-such-page", fixture: "signed-in" },
      { id: "version-updated", label: "Version updated", path: "/canvas/fail?kind=chunk", fixture: "signed-in", expectErrors: true },
    ],
  },
];

export const SCENARIOS = SECTIONS.flatMap((s) => s.scenarios);

export function frameUrl(s: Scenario, device: Device) {
  const u = new URL(s.path, "http://x");
  u.searchParams.set("fixture", s.fixture);
  u.searchParams.set("frame", `${s.id}:${device}`);
  if (s.sheet) u.searchParams.set("sheet", s.sheet);
  return u.pathname + u.search;
}
