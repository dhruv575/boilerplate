import { useSyncExternalStore } from "react";

export type ThemePref = "system" | "light" | "dark";
const KEY = "starter-theme";
const listeners = new Set<() => void>();

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(pref: ThemePref = read()) {
  const root = document.documentElement;
  if (pref === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", pref);
  // Status bar / Safari chrome follows a manual theme too, not only the OS scheme.
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const scheme = m.dataset.scheme ?? (m.media.includes("dark") ? "dark" : "light");
    m.dataset.scheme = scheme;
    if (pref === "system") m.media = `(prefers-color-scheme: ${scheme})`;
    else m.media = scheme === pref ? "all" : "not all";
  }
}

export function setTheme(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
  } catch {
    /* storage unavailable: still apply for this page view */
  }
  applyTheme(pref);
  for (const l of listeners) l();
}

/** Effective theme, resolving "system" via the media query. */
export function resolvedTheme(): "light" | "dark" {
  const pref = read();
  if (pref !== "system") return pref;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const resolved = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const mq = matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", l);
      return () => {
        listeners.delete(l);
        mq.removeEventListener("change", l);
      };
    },
    resolvedTheme,
    () => "light" as const,
  );
  // `pref` is read on each render; the subscription above re-renders when it changes.
  return { resolved, pref: read(), toggle: () => setTheme(resolved === "dark" ? "light" : "dark"), reset: () => setTheme("system") };
}
