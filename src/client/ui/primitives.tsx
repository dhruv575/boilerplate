/*
 * UI primitives. Behavior comes from Vercel's UI SDK (@ui-sdk/react, pinned
 * beta); the look comes from our tokens. Pages import from here, never from
 * @ui-sdk directly, so swapping a primitive touches one file.
 */
import { AvatarFallback, AvatarImage, Avatar as SdkAvatar } from "@ui-sdk/react/avatar";
import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { forwardRef } from "react";

import { GeneratedCover } from "./Cover";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Button ---------- */

/** `danger`: the secondary outline in danger ink, for a confirm-to-remove state. */
/** `quiet`: a muted text action (no box), e.g. "Edit note", "I'll do this later". `quiet-danger`: same, turning danger on hover ("Remove rating"). */
/** `row`: a full-width list row control (settings rows, collection picker). */
type Variant = "primary" | "secondary" | "ghost" | "accent" | "danger" | "quiet" | "quiet-danger" | "row";
/** `sheet`: the equal-width footer pair of a card sheet (Cosign: 52px, 14px radius, not a pill). */
/** `form`: full-width drawer submit (pill on phones). `hero`: onboarding step CTA. `action`: one button in the article action row (44px, tight padding). `icon`: square icon-only button in an action row. */
type Size = "sm" | "md" | "lg" | "sheet" | "form" | "hero" | "action" | "icon" | "inline" | "row";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-fg text-bg hover:opacity-90",
  accent: "bg-accent text-accent-fg hover:opacity-90",
  secondary: "border border-line-strong text-fg hover:bg-surface-subtle",
  ghost: "text-muted-strong hover:bg-surface hover:text-fg",
  danger: "border border-line-strong text-danger hover:bg-surface-subtle",
  quiet: "text-muted hover:text-fg",
  "quiet-danger": "text-muted hover:text-danger",
  row: "text-fg hover:bg-surface-subtle",
};
const SIZES: Record<Size, string> = {
  sm: "font-medium h-30px px-3 text-13 rounded-md max-md:min-h-tap max-md:h-auto",
  md: "font-medium h-9 px-4 text-14 rounded-md max-md:h-tap",
  lg: "font-medium h-50px px-5 text-16 rounded-r24",
  sheet: "font-medium h-52px px-5 text-16 rounded-r14 disabled:opacity-35",
  form: "font-medium h-tap px-4 text-14 rounded-md max-md:h-50px max-md:rounded-r24",
  hero: "font-medium h-52px px-5 text-15 rounded-r26",
  action: "font-medium h-tap px-2 text-14 rounded-md max-md:px-1.5 max-md:text-13_5",
  icon: "font-medium size-tap p-0 rounded-md",
  /** Text-sized action with a 44px touch lane on phones (pair with `quiet`). */
  inline: "min-h-tap px-1 text-13 rounded-sm md:min-h-8",
  /** List row: 52px tall, content starts at the left edge. */
  row: "min-h-52px px-2 gap-3 text-15 rounded-md justify-start",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "press inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    />
  );
});

export const buttonClass = (variant: Variant = "secondary", size: Size = "md", extra = "") =>
  cx("press inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap select-none", VARIANTS[variant], SIZES[size], extra);

/* ---------- Icons ---------- */

export const STAR_PATH = "M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.7 6.6 19.7l1.2-6L3.3 9.5l6.1-.7z";

/**
 * The one inline-metadata separator: a muted vertical bar with even spacing. Never a middle dot or bullet
 * (design rule; `bun run check` fails on them).
 */
export function Sep({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cx("mx-1.5 text-line-strong", className)}>
      |
    </span>
  );
}

export function StarIcon({ filled = true, className = "size-3.5" }: { filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d={STAR_PATH} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={filled ? 0 : 1.5} strokeLinejoin="round" />
    </svg>
  );
}

export function Icon({
  name,
  className = "size-6",
}: {
  name: "search" | "home" | "shelf" | "me" | "plus" | "sun" | "moon" | "arrow" | "check" | "chevron" | "back" | "settings" | "share" | "close";
  className?: string;
}) {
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
      {name === "chevron" && <path d="M9.5 6l6 6-6 6" {...p} />}
      {name === "back" && <path d="M14.5 6l-6 6 6 6" {...p} />}
      {name === "close" && <path d="M6 6l12 12M18 6L6 18" {...p} strokeWidth={1.8} />}
      {name === "share" && <path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" {...p} strokeWidth={1.7} />}
      {name === "check" && <path d="M5 12.5l4.5 4.5L19 7.5" {...p} />}
      {name === "settings" && (
        <>
          <circle cx="12" cy="12" r="3" {...p} />
          <path
            d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z"
            {...p}
            strokeWidth={1.4}
          />
        </>
      )}
    </svg>
  );
}

/* ---------- Stars (display) ---------- */

export function AvgStars({ avg, count, className }: { avg: number | null; count?: number; className?: string }) {
  if (avg == null) return null;
  return (
    <span className={cx("inline-flex items-center gap-1 text-star", className)}>
      <StarIcon className="size-3" />
      <span className="num text-muted">{avg.toFixed(1)}</span>
      {count != null && <span className="sr-only">from {count} ratings</span>}
    </span>
  );
}

export function StarRow({ value, size = "size-3.5" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5 text-star" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} filled={i <= value} className={size} />
      ))}
    </span>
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
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-surface size-(--avatar)"
      style={{ "--avatar": `${size}px` } as CSSProperties}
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

export { cx };
