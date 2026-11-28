import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import { type ReactNode, useEffect, useState } from "react";

import { useIsMobile } from "../lib/media";
import { Icon } from "./primitives";

export { useIsMobile } from "../lib/media";

/**
 * A bottom sheet on phones (UI SDK Drawer, draggable) and a centered dialog on
 * desktop (UI SDK Dialog). Same content either way.
 *
 * Two phone shapes:
 * - default: full-width drawer, top corners rounded, centered title (forms, long lists).
 * - `card`: Cosign's inset floating card for short tasks (rate, note): 10px from the screen
 *   edges, all corners 30px, a left-aligned title row with a close button. It rides just
 *   above the keyboard: the SDK drawer viewport tracks the visual viewport (`--keyboard-inset`,
 *   `--visual-viewport-height`), so the input and its Save are never covered.
 *   `title` may be rich (a thumbnail inline); `label` is then its plain-text name.
 *
 * Height is capped to the dynamic viewport (100dvh, so Safari's toolbar is excluded);
 * the body scrolls internally and `footer` stays pinned above the home indicator, so
 * primary actions are never pushed off screen.
 *
 * Motion: callers usually mount a Sheet already open. The UI SDK treats a popup that is open
 * on its first render as "open from the start" and skips the entrance, so we mount it closed
 * and open it on the next frame. The drawer then slides up with its own iOS spring (and fades
 * instead under reduced motion); the dialog scales 0.97 -> 1 with a fade and closes instantly.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  label,
  card = false,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Accessible name when `title` isn't plain text. */
  label?: string;
  card?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const mobile = useIsMobile();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const shown = open && mounted;
  const close = (
    <button
      type="button"
      aria-label="Close"
      onClick={() => onOpenChange(false)}
      className="press -mr-2.5 grid size-11 shrink-0 place-items-center rounded-full text-fg hover:bg-surface"
    >
      <Icon name="close" className="size-[22px]" />
    </button>
  );
  if (mobile && card) {
    return (
      <Drawer open={shown} onOpenChange={(o) => onOpenChange(o)}>
        <DrawerBackdrop className="fixed inset-0 bg-[var(--scrim)]" />
        {/* The SDK positions DrawerContent edge to edge; it stays transparent and the card is inside it. */}
        <DrawerContent
          aria-label={label}
          data-sheet="card"
          className="!m-0 !rounded-none !border-0 !bg-transparent !shadow-none !px-2.5 !pt-0 !pb-[max(10px,env(safe-area-inset-bottom))] outline-none"
        >
          <div className="flex max-h-[calc(var(--visual-viewport-height,100dvh)-max(20px,env(safe-area-inset-top))-10px)] flex-col rounded-[30px] bg-surface pt-2 pb-4 text-fg">
            <div aria-hidden="true" className="mx-auto h-1 w-8 shrink-0 rounded-full bg-line-strong" />
            <div className="flex shrink-0 items-center gap-2 pt-2 pr-4 pl-6">
              <DrawerTitle className="min-w-0 flex-1 text-[19px] font-medium tracking-[-0.02em]">{title}</DrawerTitle>
              {close}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6">{children}</div>
            {footer && <div className="shrink-0 px-4 pt-3">{footer}</div>}
          </div>
        </DrawerContent>
      </Drawer>
    );
  }
  if (mobile) {
    return (
      <Drawer open={shown} onOpenChange={(o) => onOpenChange(o)}>
        <DrawerBackdrop className="fixed inset-0 bg-[var(--scrim)]" />
        <DrawerContent
          aria-label={label}
          className={`flex max-h-[calc(100dvh-max(12px,env(safe-area-inset-top)))] w-full flex-col rounded-t-[28px] bg-surface pt-2.5 text-fg outline-none ${footer ? "" : "pb-[max(34px,env(safe-area-inset-bottom))]"}`}
        >
          <div aria-hidden="true" className="mx-auto mb-[18px] h-1 w-9 shrink-0 rounded-full bg-line-strong" />
          <DrawerTitle className="shrink-0 px-[22px] text-center text-[17px] font-semibold tracking-[-0.02em]">{title}</DrawerTitle>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[22px]">{children}</div>
          {footer && <div className="shrink-0 border-t border-line px-[22px] pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">{footer}</div>}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={shown} onOpenChange={(o) => onOpenChange(o)}>
      <DialogBackdrop className="fixed inset-0 bg-[var(--scrim)] transition-opacity duration-200 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-0" />
      <DialogContent
        aria-label={label}
        className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-48px)] w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[14px] bg-bg text-fg [box-shadow:var(--shadow-dialog)] outline-none transition-[opacity,scale] duration-200 ease-out data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-0"
      >
        {card ? (
          <div className="flex shrink-0 items-center gap-2 pt-4 pr-4 pl-6">
            <DialogTitle className="min-w-0 flex-1 text-[18px] font-medium tracking-[-0.02em]">{title}</DialogTitle>
            {close}
          </div>
        ) : (
          <DialogTitle className="shrink-0 px-6 pt-6 text-[18px] font-semibold tracking-[-0.02em]">{title}</DialogTitle>
        )}
        <div className={`min-h-0 flex-1 overflow-y-auto px-6 ${footer ? "pb-2" : "pb-6"}`}>{children}</div>
        {footer && <div className="shrink-0 px-6 pt-2 pb-6">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
