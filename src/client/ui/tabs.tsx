import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Tabs, TabsIndicator, TabsList, TabsTab } from "@ui-sdk/react/tabs";
import type { ReactNode } from "react";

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
