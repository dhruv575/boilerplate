import { Input as SdkInput } from "@ui-sdk/react/input";
import { type ComponentProps, type ReactNode, type Ref, useLayoutEffect, useRef } from "react";

import { cx } from "./primitives";

/* ---------- Input (UI SDK) ---------- */

type TextInputProps = ComponentProps<typeof SdkInput>;

export function TextInput({ className, ...rest }: TextInputProps): ReactNode {
  return (
    <SdkInput
      className={cx(
        "h-10 w-full rounded-sm border border-line-strong bg-bg px-3 text-14 text-fg placeholder:text-muted outline-none focus-visible:border-fg max-md:h-12 max-md:rounded-r18 max-md:px-4 max-md:text-16",
        typeof className === "string" ? className : undefined,
      )}
      {...rest}
    />
  );
}

/** Multi-line text (notes, bio). 16px on phones; styles live in app.css `.note-field`. */
export function TextArea({
  className,
  variant = "boxed",
  ref,
  ...rest
}: ComponentProps<"textarea"> & {
  /**
   * `boxed`: bordered field (forms, bio). `bare`: Cosign's note composer, borderless large type
   * straight on the sheet surface, growing with its content (use in a card sheet with its own
   * Cancel/Save footer). `editor`: the post editor's tall monospace Markdown field.
   */
  variant?: "boxed" | "bare" | "editor";
}): ReactNode {
  const own = useRef<HTMLTextAreaElement | null>(null);
  // Auto-grow (bare): measure after each value change; field-sizing isn't in every Safari yet.
  useLayoutEffect(() => {
    const el = own.current;
    if (variant !== "bare" || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  });
  const setRef = (el: HTMLTextAreaElement | null) => {
    own.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) (ref as { current: HTMLTextAreaElement | null }).current = el;
  };
  return (
    <textarea
      ref={setRef as Ref<HTMLTextAreaElement>}
      className={cx(variant === "bare" ? "note-bare" : variant === "editor" ? "note-field editor-field" : "note-field", className)}
      {...rest}
    />
  );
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
        "flex h-10 w-full items-center rounded-sm border border-line-strong bg-bg text-14 text-fg focus-within:border-fg max-md:h-12 max-md:rounded-r18 max-md:text-16",
        typeof className === "string" ? className : undefined,
      )}
    >
      <span aria-hidden="true" className="shrink-0 pr-0.5 pl-3 text-muted select-none max-md:pl-4">
        {prefix}
      </span>
      <SdkInput
        className="h-full min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !py-0 !pl-0 pr-3 text-14 text-fg !shadow-none max-md:text-16 outline-none placeholder:text-muted max-md:pr-4"
        {...rest}
      />
    </div>
  );
}
