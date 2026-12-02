/*
 * Board <-> frame protocol for the design canvas (dev only). The board broadcasts the theme
 * on a BroadcastChannel; every frame (same origin) applies it as an override stylesheet.
 * Frames report status (ready, console errors, horizontal overflow) to the board with
 * postMessage. The channel name doubles as the marker the production-bundle test looks for.
 */
import { googleFontUrl, type Tokens, toCss, validateTokens } from "./tokens-model";

export const CHANNEL = "starter-design-canvas";
export type Scheme = "system" | "light" | "dark";
export interface CanvasState {
  tokens: Tokens;
  scheme: Scheme;
}
export type ChannelMsg = { type: "state"; state: CanvasState } | { type: "hello" };
export interface FrameReport {
  source: typeof CHANNEL;
  id: string;
  status: "ready";
  errors: string[];
  overflow: boolean;
  /** Document height, so the component sheet frame can grow to fit. */
  height: number;
}

const DRAFT_KEY = "starter-canvas-draft";

export function loadDraft(): CanvasState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as CanvasState | null;
    if (!raw) return null;
    const v = validateTokens(raw.tokens);
    return v.ok ? { tokens: v.value, scheme: raw.scheme === "light" || raw.scheme === "dark" ? raw.scheme : "system" } : null;
  } catch {
    return null;
  }
}
export function saveDraft(s: CanvasState | null) {
  try {
    if (s) localStorage.setItem(DRAFT_KEY, JSON.stringify(s));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* storage unavailable: the board still broadcasts */
  }
}

/** Apply a theme to this document: override stylesheet, forced scheme, preview font. */
export function applyState(s: CanvasState) {
  const head = document.head;
  let style = document.getElementById("canvas-tokens");
  if (!style) {
    style = document.createElement("style");
    style.id = "canvas-tokens";
  }
  head.append(style); // always last, after Vite's injected styles
  style.textContent = toCss(s.tokens);
  const root = document.documentElement;
  if (s.scheme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", s.scheme);
  const href = googleFontUrl(s.tokens.font);
  if (href && !document.querySelector(`link[data-canvas-font="${s.tokens.font}"]`)) {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href });
    link.dataset.canvasFont = s.tokens.font;
    head.append(link);
  }
}
