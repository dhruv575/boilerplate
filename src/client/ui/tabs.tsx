import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import type { CSSProperties, ReactNode } from "react";

import { cx } from "./primitives";

/* ---------- Segmented control (UI SDK) ---------- */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  activeClass = "bg-raised text-fg",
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
      className={cx("relative isolate grid grid-cols-(--cols) rounded-md bg-surface p-3px", className)}
      style={{ "--cols": `repeat(${options.length}, 1fr)` } as CSSProperties}
    >
      <SegmentedControlIndicator
        className={cx(
          "absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-sm transition-tab duration-200 ease-out not-data-visible:hidden",
          "shadow-segment",
          // No value → no indicator. The SDK can leave it parked on the last item, which
          // read as "Shelved" pre-selected on an untouched article.
          value == null && "hidden",
          activeClass,
        )}
      />
      {options.map((o) => (
        <SegmentedControlItem
          key={o.value}
          value={o.value}
          className="press flex h-8 cursor-pointer items-center justify-center gap-1 rounded-sm text-13 text-muted-strong data-checked:font-medium data-checked:text-fg max-md:h-tap"
        >
          {o.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
