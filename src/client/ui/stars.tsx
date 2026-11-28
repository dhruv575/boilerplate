/*
 * Star picker: five real buttons in a radiogroup. Nothing is filled until the value
 * is set: hover preview applies to a mouse pointer only, never to focus or touch,
 * which is what made the old sheet look pre-rated on iPhone (focus moved to star 1).
 */
import type { CSSProperties } from "react";
import { useState } from "react";

import { cx, StarIcon } from "./primitives";

export const STAR_WORDS = ["", "Didn't like it", "It was OK", "Liked it", "Really liked it", "It was amazing"];

export function StarPicker({
  value,
  onChange,
  size = "size-10",
  className,
  label = "Your rating",
  pop = true,
}: {
  value: number | null;
  onChange: (v: number) => void;
  size?: string;
  className?: string;
  label?: string;
  pop?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div role="radiogroup" aria-label={label} className={cx("flex", className)} onPointerLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        // Semantic-element rule is off (jsx-a11y/prefer-tag-over-role): star radiogroup with roving tabindex and arrow keys, styled as icons; native radios can't render these.
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n === 1 ? "" : "s"}: ${STAR_WORDS[n]}`}
          tabIndex={value === n || (value == null && n === 1) ? 0 : -1}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            const next = Math.min(5, Math.max(1, (value ?? 0) + d));
            onChange(next);
            (e.currentTarget.parentElement?.children[next - 1] as HTMLElement | undefined)?.focus();
          }}
          className="star-btn grid min-h-tap min-w-tap cursor-pointer place-items-center rounded-md text-star"
        >
          <span
            key={pop && value != null && n <= value ? `on-${value}` : "off"}
            className={cx(pop && value != null && n <= value && "star-pop")}
            style={{ "--delay": `${(n - 1) * 35}ms` } as CSSProperties}
          >
            <StarIcon filled={n <= shown} className={size} />
          </span>
        </button>
      ))}
    </div>
  );
}
