/*
 * Rating input (UI SDK Rating) with the star "pop". Lives apart from primitives.tsx so
 * the motion library only loads with the article page chunk.
 */
import { Rating, RatingItem } from "@ui-sdk/react/rating";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { StarIcon, cx } from "./primitives";


export function RatingInput({
  value,
  onChange,
  size = "size-7",
  gap = "gap-1.5",
  className,
  label = "Your rating",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  size?: string;
  gap?: string;
  className?: string;
  label?: string;
}) {
  return (
    <Rating
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v)}
      deselectable
      getValueLabel={(v) => `${v} star${v === 1 ? "" : "s"}`}
      className={cx("flex", gap, className)}
    >
      <RatingItem
        className="relative grid cursor-pointer place-items-center rounded-md text-[var(--star)] max-md:min-h-[44px]"
      >
        {({ fill, index, highlighted }: { fill: number; index: number; highlighted: boolean }) => (
          <AnimatedStar filled={fill >= 1} index={index} highlighted={highlighted} size={size} />
        )}
      </RatingItem>
    </Rating>
  );
}

/**
 * One star: fills with a small spring "pop", staggered left to right, like a count
 * landing. Hover previews lift slightly. Reduced motion: instant fill, no pop.
 */
function AnimatedStar({ filled, index, highlighted, size }: { filled: boolean; index: number; highlighted: boolean; size: string }) {
  const reduce = useReducedMotion();
  const was = useRef(filled);
  const [pop, setPop] = useState(0);
  useEffect(() => {
    if (filled && !was.current) setPop((p) => p + 1);
    was.current = filled;
  }, [filled]);
  return (
    <motion.span
      className="grid place-items-center"
      key={reduce ? "s" : `pop-${pop}`}
      initial={reduce || pop === 0 ? false : { scale: 0.6 }}
      animate={{ scale: highlighted && !filled ? 1.08 : 1 }}
      whileTap={reduce ? undefined : { scale: 0.92 }}
      transition={
        reduce
          ? { duration: 0 }
          : { type: "spring", stiffness: 520, damping: 18, mass: 0.6, delay: pop ? (index - 1) * 0.035 : 0 }
      }
    >
      <StarIcon filled={filled || highlighted} className={size} />
    </motion.span>
  );
}


/* ---------- Segmented control (UI SDK) ---------- */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  activeClass = "bg-[var(--raised)] text-fg",
}: {
  value: T | null;
  onChange: (v: T | null) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
  activeClass?: string;
}) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as T | null)}
      className={cx("relative isolate grid rounded-[var(--radius)] bg-surface p-[3px]", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      <SegmentedControlIndicator
        className={cx(
          "absolute -z-10 rounded-[var(--radius-sm)] transition-[left,width] duration-200 ease-out not-data-visible:hidden",
          "[box-shadow:0_1px_2px_rgb(0_0_0/0.06)]",
          // No value → no indicator. The SDK can leave it parked on the last item, which
          // read as "Shelved" pre-selected on an untouched article.
          value == null && "hidden",
          activeClass,
        )}
        style={{
          left: "var(--segmented-control-indicator-left)",
          width: "var(--segmented-control-indicator-width)",
          top: "var(--segmented-control-indicator-top)",
          height: "var(--segmented-control-indicator-height)",
        }}
      />
      {options.map((o) => (
        <SegmentedControlItem
          key={o.value}
          value={o.value}
          className="press flex h-8 cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-sm)] text-[13px] text-muted-strong data-checked:font-medium data-checked:text-fg max-md:h-11"
        >
          {o.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

