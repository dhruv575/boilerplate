/*
 * Motion pieces (number ticker) for the rating interaction, modeled on Cosign's cosign/connect flow
 * (see docs/design/rating-interaction.md). One easing, 150–250ms for UI, everything
 * collapses to an instant change under prefers-reduced-motion.
 */
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export const EASE = [0.2, 0, 0, 1] as const;

export { DrawnCheck, Spinner } from "./feedback";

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
