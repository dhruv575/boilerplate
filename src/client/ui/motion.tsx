/*
 * Motion pieces for the rating interaction, modeled on Cosign's cosign/connect flow
 * (see docs/design/rating-interaction.md). One easing, 150–250ms for UI, everything
 * collapses to an instant change under prefers-reduced-motion.
 */
import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export const EASE = [0.2, 0, 0, 1] as const;

export { DrawnCheck, Spinner } from "./feedback";

import { DrawnCheck, Spinner } from "./feedback";

const format = (n: number, decimals: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

/** A number that ticks from its previous value to the new one (tabular, so nothing jumps). */
export function Ticker({ value, decimals = 0, className = "" }: { value: number | null; decimals?: number; className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const fmt = (n: number) => format(n, decimals);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const el = ref.current;
    if (!el || value == null) return;
    if (reduce || from == null || from === value) {
      el.textContent = format(value, decimals);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.45,
      ease: EASE,
      onUpdate: (n) => {
        el.textContent = format(n, decimals);
      },
    });
    return () => controls.stop();
  }, [value, reduce, decimals]);
  return (
    <span ref={ref} className={`num ${className}`}>
      {value == null ? "–" : fmt(value)}
    </span>
  );
}

export type SaveState = "idle" | "saving" | "saved" | "error";

/** "Saving…" → "Saved ✓" that fades after a moment. Announced politely. */
export function SaveStatus({ state }: { state: SaveState }) {
  const [visible, setVisible] = useState(state);
  useEffect(() => {
    setVisible(state);
    if (state === "saved") {
      const t = setTimeout(() => setVisible("idle"), 1600);
      return () => clearTimeout(t);
    }
  }, [state]);
  return (
    <span aria-live="polite" className="inline-flex h-5 items-center gap-1 text-[12.5px] text-muted">
      {visible === "saving" && (
        <motion.span key="saving" className="inline-flex items-center gap-1" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
          <Spinner className="size-3" /> Saving
        </motion.span>
      )}
      {visible === "saved" && (
        <motion.span
          key="saved"
          className="inline-flex items-center gap-1 text-success"
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE }}
        >
          <DrawnCheck className="size-3.5" /> Saved
        </motion.span>
      )}
      {visible === "error" && <span className="text-danger">Not saved</span>}
    </span>
  );
}
