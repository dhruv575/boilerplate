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

/** Multi-line text (notes, bio). 16px on phones; styles live in app.css `.note-field`. */
export function TextArea({ className, ...rest }: ComponentProps<"textarea">): ReactNode {
  return <textarea className={cx("note-field", className)} {...rest} />;
}

/**
 * Input with an inline prefix ("@"): the border lives on the wrapper and the prefix is a
 * flex item, so it never overlaps the text at any padding or font size. 16px on phones
 * so iOS Safari doesn't zoom on focus.
 */
export function PrefixInput({ prefix, className, ...rest }: TextInputProps & { prefix: string }): ReactNode {
  return (
    <div
      className={cx(
        "flex h-10 w-full items-center rounded-[var(--radius-sm)] border border-line-strong bg-bg text-[14px] text-fg focus-within:border-fg max-md:h-12 max-md:rounded-[18px] max-md:text-[16px]",
        typeof className === "string" ? className : undefined,
      )}
    >
      <span aria-hidden="true" className="shrink-0 pr-0.5 pl-3 text-muted select-none max-md:pl-4">
        {prefix}
      </span>
      <SdkInput
        className="h-full min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !py-0 !pl-0 pr-3 text-[14px] text-fg !shadow-none max-md:text-[16px] outline-none placeholder:text-muted max-md:pr-4"
        {...rest}
      />
    </div>
  );
}
