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
      { id: "discover-new", label: "New reader (onboarding unfinished)", path: "/", fixture: "new-reader" },
      { id: "add-publication", label: "Add publication sheet", path: "/account/settings", fixture: "signed-in", sheet: "add-publication" },
    ],
  },
  {
    id: "search",
    title: "Search",
    scenarios: [
      { id: "search-empty", label: "Empty", path: "/search", fixture: "signed-in" },
      { id: "search-results", label: "Results", path: "/search?q=city", fixture: "signed-in" },
      { id: "search-none", label: "No results", path: "/search?q=zzzz", fixture: "no-results" },
    ],
  },
  {
    id: "article",
    title: "Article",
    scenarios: [
      { id: "article-unrated", label: "Unrated", path: "/a/101", fixture: "signed-in" },
      { id: "article-rated", label: "Rated", path: "/a/101", fixture: "rated" },
      { id: "article-nocover", label: "No cover", path: "/a/102", fixture: "signed-in" },
      { id: "article-out", label: "Signed out", path: "/a/101", fixture: "signed-out" },
      { id: "rate-sheet", label: "Rating sheet", path: "/a/101", fixture: "signed-in", sheet: "rate" },
      { id: "note-sheet", label: "Note sheet", path: "/a/101", fixture: "signed-in", sheet: "note" },
    ],
  },
  {
    id: "publication",
    title: "Publication",
    scenarios: [
      { id: "pub-unfollowed", label: "Not followed", path: "/p/the-long-read", fixture: "signed-in" },
      { id: "pub-followed", label: "Followed", path: "/p/the-long-read", fixture: "followed" },
      { id: "category", label: "Category", path: "/c/Science", fixture: "signed-in" },
    ],
  },
  {
    id: "profile",
    title: "Profile",
    scenarios: [
      { id: "profile-owner", label: "Owner (Me tab)", path: "/account", fixture: "signed-in" },
      { id: "profile-visitor", label: "Visitor", path: "/u/maya", fixture: "signed-out" },
      { id: "profile-new", label: "Owner, new reader", path: "/account", fixture: "new-reader" },
      { id: "friends", label: "Friends", path: "/friends", fixture: "signed-in" },
      { id: "ratings", label: "All ratings", path: "/u/maya/ratings", fixture: "signed-in" },
    ],
  },
  {
    id: "me",
    title: "Me and settings",
    scenarios: [
      { id: "shelves", label: "Shelves", path: "/me", fixture: "signed-in" },
      { id: "shelves-empty", label: "Shelves, empty", path: "/me", fixture: "new-reader" },
      { id: "following", label: "Following", path: "/following", fixture: "signed-in" },
      { id: "settings", label: "Settings", path: "/account/settings", fixture: "signed-in" },
      { id: "edit-profile", label: "Edit profile", path: "/account/edit", fixture: "signed-in" },
    ],
  },
  {
    id: "auth",
    title: "Sign in and onboarding",
    scenarios: [
      { id: "signed-out-me", label: "Me, signed out", path: "/account", fixture: "signed-out" },
      { id: "signin-sheet", label: "Sign-in sheet", path: "/account", fixture: "signed-out", sheet: "signin" },
      { id: "onboarding-1", label: "Onboarding: handle and photo", path: "/welcome?step=1", fixture: "onboarding" },
      { id: "onboarding-2", label: "Onboarding: topics", path: "/welcome?step=2", fixture: "onboarding" },
      { id: "onboarding-3", label: "Onboarding: follow", path: "/welcome?step=3", fixture: "onboarding" },
      { id: "onboarding-4", label: "Onboarding: rate", path: "/welcome?step=4", fixture: "onboarding" },
    ],
  },
  {
    id: "loading",
    title: "Loading skeletons",
    scenarios: [
      { id: "loading-discover", label: "Discover", path: "/", fixture: "loading" },
      { id: "loading-article", label: "Article", path: "/a/101", fixture: "loading" },
      { id: "loading-profile", label: "Profile", path: "/u/maya", fixture: "loading" },
      { id: "loading-search", label: "Search", path: "/search?q=city", fixture: "loading" },
      { id: "loading-shelves", label: "Shelves", path: "/me", fixture: "loading" },
    ],
  },
  {
    id: "errors",
    title: "Errors and edge screens",
    scenarios: [
      { id: "api-error", label: "API error (article)", path: "/a/101", fixture: "error" },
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
