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
    id: "home",
    title: "Home",
    scenarios: [
      { id: "home-out", label: "Signed out", path: "/", fixture: "signed-out" },
      { id: "home-in", label: "Signed in", path: "/", fixture: "signed-in" },
      { id: "home-new", label: "New user (follows no one)", path: "/", fixture: "new-user" },
    ],
  },
  {
    id: "search",
    title: "Search",
    scenarios: [
      { id: "search-empty", label: "Empty", path: "/search", fixture: "signed-in" },
      { id: "search-results", label: "Results", path: "/search?q=soup", fixture: "signed-in" },
      { id: "search-none", label: "No results", path: "/search?q=zzzz", fixture: "no-results" },
    ],
  },
  {
    id: "post",
    title: "Reading view",
    scenarios: [
      { id: "post-in", label: "Signed in (liked)", path: "/p/1", fixture: "signed-in" },
      { id: "post-nocover", label: "No cover", path: "/p/2", fixture: "signed-in" },
      { id: "post-out", label: "Signed out", path: "/p/1", fixture: "signed-out" },
      { id: "post-draft", label: "Your draft", path: "/p/1", fixture: "owner" },
    ],
  },
  {
    id: "compose",
    title: "Editor",
    scenarios: [
      { id: "compose-new", label: "New post", path: "/new", fixture: "signed-in" },
      { id: "compose-edit", label: "Editing a draft", path: "/p/1/edit", fixture: "owner" },
      { id: "compose-out", label: "Signed out", path: "/new", fixture: "signed-out" },
    ],
  },
  {
    id: "mine",
    title: "Your posts",
    scenarios: [
      { id: "my-posts", label: "Drafts, scheduled, published", path: "/me", fixture: "signed-in" },
      { id: "my-posts-new", label: "New user", path: "/me", fixture: "new-user" },
    ],
  },
  {
    id: "profile",
    title: "Author page",
    scenarios: [
      { id: "profile-owner", label: "Owner (Me tab)", path: "/account", fixture: "signed-in" },
      { id: "profile-visitor", label: "Visitor", path: "/u/maya", fixture: "signed-out" },
      { id: "profile-new", label: "Owner, new user", path: "/account", fixture: "new-user" },
      { id: "followers", label: "Followers", path: "/u/maya/followers", fixture: "signed-in" },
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
      { id: "loading-home", label: "Home", path: "/", fixture: "loading" },
      { id: "loading-post", label: "Post", path: "/p/1", fixture: "loading" },
      { id: "loading-profile", label: "Author page", path: "/u/maya", fixture: "loading" },
      { id: "loading-search", label: "Search", path: "/search?q=soup", fixture: "loading" },
      { id: "loading-mine", label: "Your posts", path: "/me", fixture: "loading" },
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
