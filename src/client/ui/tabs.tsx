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

