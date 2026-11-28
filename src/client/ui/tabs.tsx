import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Tabs, TabsIndicator, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import type { CSSProperties, ReactNode } from "react";

import { cx } from "./primitives";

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
        <TabsIndicator className="absolute top-(--active-tab-top) left-(--active-tab-left) -z-10 h-(--active-tab-height) w-(--active-tab-width) rounded-full bg-fg transition-tab duration-200 ease-out not-data-visible:hidden" />
        {options.map((o) => (
          <TabsTab
            key={o.value}
            value={o.value}
            className="press inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-13_5 font-medium whitespace-nowrap text-muted-strong data-selected:text-bg max-md:h-9"
          >
            {o.label}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  );
}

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
