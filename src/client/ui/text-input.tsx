import { Input as SdkInput } from "@ui-sdk/react/input";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./primitives";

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

