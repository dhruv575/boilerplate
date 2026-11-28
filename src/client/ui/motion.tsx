/*
 * Motion pieces for the rating interaction, modeled on Cosign's cosign/connect flow
 * (see docs/design/rating-interaction.md). One easing, 150–250ms for UI, everything
 * collapses to an instant change under prefers-reduced-motion.
 */
import { animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

export const EASE = [0.2, 0, 0, 1] as const;

/** Small busy ring that keeps the label visible next to it (Cosign keeps labels while busy). */
export function Spinner({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`${className} animate-spin motion-reduce:animate-none`} aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14 8a6 6 0 0 0-6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** A checkmark that draws itself in ~220ms. */
export function DrawnCheck({ className = "size-3.5", delay = 0 }: { className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <motion.path
        d="M5 12.5l4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.22, ease: EASE, delay }}
      />
    </svg>
  );
}

/** A number that ticks from its previous value to the new one (tabular, so nothing jumps). */
export function Ticker({ value, decimals = 0, className = "" }: { value: number | null; decimals?: number; className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(value);
  const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const el = ref.current;
    if (!el || value == null) return;
    if (reduce || from == null || from === value) {
      el.textContent = fmt(value);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.45,
      ease: EASE,
      onUpdate: (n) => (el.textContent = fmt(n)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduce]);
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
        <motion.span key="saved" className="inline-flex items-center gap-1 text-success" initial={{ opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE }}>
          <DrawnCheck className="size-3.5" /> Saved
        </motion.span>
      )}
      {visible === "error" && <span className="text-danger">Not saved</span>}
    </span>
  );
}
