/*
 * Theme panel state (dev only): the tokens on disk (GET /__canvas/tokens, served by
 * scripts/canvas-plugin.ts), the unsaved draft, and the broadcast to every frame.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import { CHANNEL, type CanvasState, type ChannelMsg, loadDraft, saveDraft } from "./channel";
import { type Tokens, toCss } from "./tokens-model";

export const TOKENS_ENDPOINT = "/__canvas/tokens";

async function readFile(): Promise<Tokens> {
  const res = await fetch(TOKENS_ENDPOINT);
  if (!res.ok) throw new Error(`Couldn't read tokens (${res.status}).`);
  return ((await res.json()) as { tokens: Tokens }).tokens;
}

export function useCanvasTheme() {
  const qc = useQueryClient();
  const file = useQuery({ queryKey: [TOKENS_ENDPOINT], queryFn: readFile, staleTime: Number.POSITIVE_INFINITY });
  const [draft, setDraftState] = useState<CanvasState | null>(loadDraft);
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "error"; text?: string }>({ kind: "idle" });
  const fileTokens = file.data;
  const state = useMemo<CanvasState | null>(() => draft ?? (fileTokens ? { tokens: fileTokens, scheme: "system" } : null), [draft, fileTokens]);

  const latest = useRef(state);
  const channel = useRef<BroadcastChannel | null>(null);
  // External system: the BroadcastChannel the frames listen on. Frames that load later say hello.
  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<ChannelMsg>) => {
      // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage has no targetOrigin (same-origin by definition)
      if (e.data.type === "hello" && latest.current) ch.postMessage({ type: "state", state: latest.current } satisfies ChannelMsg);
    };
    return () => ch.close();
  }, []);
  useEffect(() => {
    latest.current = state;
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage has no targetOrigin (same-origin by definition)
    if (state) channel.current?.postMessage({ type: "state", state } satisfies ChannelMsg);
    saveDraft(draft);
  }, [state, draft]);

  const set = (patch: Partial<CanvasState> | ((s: CanvasState) => CanvasState)) => {
    if (!state) return;
    setStatus({ kind: "idle" });
    setDraftState(typeof patch === "function" ? patch(state) : { ...state, ...patch });
  };
  const setTokens = (fn: (t: Tokens) => Tokens) => set((s) => ({ ...s, tokens: fn(s.tokens) }));

  async function save() {
    if (!state) return;
    setStatus({ kind: "saving" });
    const res = await fetch(TOKENS_ENDPOINT, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(state.tokens) });
    const body = (await res.json().catch(() => ({}))) as { tokens?: Tokens; error?: string };
    if (!res.ok || !body.tokens) {
      setStatus({ kind: "error", text: body.error ?? `Save failed (${res.status}).` });
      return;
    }
    qc.setQueryData([TOKENS_ENDPOINT], body.tokens);
    setDraftState({ tokens: body.tokens, scheme: state.scheme });
    setStatus({ kind: "saved", text: "Saved to src/client/styles/tokens.css" });
  }
  function reset() {
    setDraftState(null);
    setStatus({ kind: "idle" });
    void qc.invalidateQueries({ queryKey: [TOKENS_ENDPOINT] });
  }
  async function copyCss() {
    if (!state) return;
    await navigator.clipboard.writeText(toCss(state.tokens, { boost: false })).catch(() => {});
    setStatus({ kind: "saved", text: "CSS copied" });
  }

  const dirty = !!state && !!file.data && JSON.stringify(state.tokens) !== JSON.stringify(file.data);
  return { state, file: file.data, error: file.error, dirty, status, set, setTokens, save, reset, copyCss };
}
export type CanvasTheme = ReturnType<typeof useCanvasTheme>;
