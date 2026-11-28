/*
 * Stacks UI primitives. Behavior comes from Vercel's UI SDK (@ui-sdk/react, pinned
 * beta); the look comes from our tokens. Pages import from here, never from
 * @ui-sdk directly, so swapping a primitive touches one file.
 */
import { Avatar as SdkAvatar, AvatarFallback, AvatarImage } from "@ui-sdk/react/avatar";
import { Input as SdkInput } from "@ui-sdk/react/input";
import { Rating, RatingItem } from "@ui-sdk/react/rating";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Tabs, TabsIndicator, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { forwardRef, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { GeneratedCover } from "./Cover";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Button ---------- */

type Variant = "primary" | "secondary" | "ghost" | "accent";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-fg text-bg hover:opacity-90",
  accent: "bg-accent text-white hover:opacity-90",
  secondary: "border border-line-strong text-fg hover:bg-surface-subtle",
  ghost: "text-muted-strong hover:bg-surface hover:text-fg",
};
const SIZES: Record<Size, string> = {
  sm: "h-[30px] px-3 text-[13px] rounded-[var(--radius)] max-md:min-h-[44px] max-md:h-auto",
  md: "h-9 px-4 text-[14px] rounded-[var(--radius)]",
  lg: "h-[50px] px-5 text-[16px] rounded-[24px]",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }
>(function Button({ variant = "secondary", size = "md", className, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "press inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    />
  );
});

export const buttonClass = (variant: Variant = "secondary", size: Size = "md", extra = "") =>
  cx(
    "press inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none",
    VARIANTS[variant],
    SIZES[size],
    extra,
  );

/* ---------- Icons ---------- */

export const STAR_PATH = "M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.7 6.6 19.7l1.2-6L3.3 9.5l6.1-.7z";

export function StarIcon({ filled = true, className = "size-3.5" }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d={STAR_PATH}
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Icon({ name, className = "size-6" }: { name: "search" | "home" | "shelf" | "me" | "plus" | "sun" | "moon" | "arrow" | "check"; className?: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {name === "search" && (
        <>
          <circle cx="11" cy="11" r="6.5" {...p} />
          <path d="M16 16l4 4" {...p} />
        </>
      )}
      {name === "home" && <path d="M4 10.5L12 4l8 6.5V20H4z" {...p} />}
      {name === "shelf" && <path d="M5 4h4v16H5zM10 4h4v16h-4zM15.5 5l3.5-1 2.5 15.5-3.5 1z" {...p} strokeWidth={1.5} />}
      {name === "me" && (
        <>
          <circle cx="12" cy="8.5" r="3.5" {...p} />
          <path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5" {...p} />
        </>
      )}
      {name === "plus" && <path d="M12 5v14M5 12h14" {...p} />}
      {name === "sun" && (
        <>
          <circle cx="12" cy="12" r="4" {...p} />
          <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" {...p} />
        </>
      )}
      {name === "moon" && <path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" {...p} />}
      {name === "arrow" && <path d="M8 16L16 8M9 8h7v7" {...p} />}
      {name === "check" && <path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
    </svg>
  );
}

/* ---------- Stars (display) ---------- */

export function AvgStars({ avg, count, className }: { avg: number | null; count?: number; className?: string }) {
  if (avg == null) return null;
  return (
    <span className={cx("inline-flex items-center gap-1 text-[var(--star)]", className)}>
      <StarIcon className="size-3" />
      <span className="num text-muted">{avg.toFixed(1)}</span>
      {count != null && <span className="sr-only">from {count} ratings</span>}
    </span>
  );
}

export function StarRow({ value, size = "size-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5 text-[var(--star)]" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} filled={i <= value} className={size} />
      ))}
    </span>
  );
}

/* ---------- Rating input (UI SDK Rating) ---------- */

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

/* ---------- Pill tabs (UI SDK Tabs) with animated indicator ---------- */

export function PillTabs<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as T)}>
      <TabsList aria-label={label} className={cx("no-scrollbar relative isolate flex gap-1.5 overflow-x-auto", className)}>
        <TabsIndicator
          className="absolute -z-10 rounded-full bg-fg transition-[left,width] duration-200 ease-out not-data-visible:hidden"
          style={{
            left: "var(--active-tab-left)",
            width: "var(--active-tab-width)",
            top: "var(--active-tab-top)",
            height: "var(--active-tab-height)",
          }}
        />
        {options.map((o) => (
          <TabsTab
            key={o.value}
            value={o.value}
            className="press inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-[13.5px] font-medium whitespace-nowrap text-muted-strong data-selected:text-bg max-md:h-9"
          >
            {o.label}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}

/* ---------- Avatar (UI SDK) ---------- */

export function Avatar({ name, src, size = 30 }: { name: string; src?: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <SdkAvatar
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface"
      style={{ width: size, height: size }}
    >
      {src && <AvatarImage src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      <AvatarFallback className="absolute inset-0 grid place-items-center">
        <span className="absolute inset-0">
          <GeneratedCover seed={`u:${name}`} />
        </span>
        <span className="sr-only">{name}</span>
        <span aria-hidden="true" className="relative hidden">
          {initials}
        </span>
      </AvatarFallback>
    </SdkAvatar>
  );
}

/* ---------- Input (UI SDK) ---------- */

type TextInputProps = ComponentProps<typeof SdkInput>;

export function TextInput({ className, ...rest }: TextInputProps): ReactNode {
  return (
    <SdkInput
      className={cx(
        "h-10 w-full rounded-[var(--radius-sm)] border border-line-strong bg-bg px-3 text-[14px] text-fg placeholder:text-muted outline-none focus-visible:border-fg max-md:h-12 max-md:rounded-[18px] max-md:px-4 max-md:text-[16px]",
        typeof className === "string" ? className : undefined,
      )}
      {...rest}
    />
  );
}

/* ---------- Skeleton ---------- */

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("skeleton", className)} />;
}

export { cx };
