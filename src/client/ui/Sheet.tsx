import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import { type ReactNode, useEffect, useState } from "react";
import { useIsMobile } from "../lib/media";

export { useIsMobile } from "../lib/media";

/**
 * A bottom sheet on phones (UI SDK Drawer, draggable) and a centered dialog on
 * desktop (UI SDK Dialog). Same content either way.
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
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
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
  if (mobile) {
    return (
      <Drawer open={shown} onOpenChange={(o) => onOpenChange(o)}>
        <DrawerBackdrop className="fixed inset-0 bg-[var(--scrim)]" />
        <DrawerContent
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
      <DialogContent className="fixed top-1/2 left-1/2 flex max-h-[calc(100dvh-48px)] w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[14px] bg-bg text-fg [box-shadow:var(--shadow-dialog)] outline-none transition-[opacity,scale] duration-200 ease-out data-starting-style:scale-[0.97] data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-0">
        <DialogTitle className="shrink-0 px-6 pt-6 text-[18px] font-semibold tracking-[-0.02em]">{title}</DialogTitle>
        <div className={`min-h-0 flex-1 overflow-y-auto px-6 ${footer ? "pb-2" : "pb-6"}`}>{children}</div>
        {footer && <div className="shrink-0 px-6 pt-2 pb-6">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}
