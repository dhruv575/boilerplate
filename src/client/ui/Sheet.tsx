import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import { type ReactNode, useSyncExternalStore } from "react";

const MOBILE = "(max-width: 720px)";

export function useIsMobile() {
  return useSyncExternalStore(
    (l) => {
      const mq = matchMedia(MOBILE);
      mq.addEventListener("change", l);
      return () => mq.removeEventListener("change", l);
    },
    () => matchMedia(MOBILE).matches,
    () => false,
  );
}

/**
 * A bottom sheet on phones (UI SDK Drawer, draggable) and a centered dialog on
 * desktop (UI SDK Dialog). Same content either way.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <Drawer open={open} onOpenChange={(o) => onOpenChange(o)}>
        <DrawerBackdrop className="fixed inset-0 bg-[var(--scrim)]" />
        <DrawerContent className="w-full rounded-t-[28px] bg-surface px-[22px] pt-2.5 pb-[max(34px,env(safe-area-inset-bottom))] text-fg outline-none">
          <div aria-hidden="true" className="mx-auto mb-[18px] h-1 w-9 rounded-full bg-line-strong" />
          <DrawerTitle className="text-center text-[17px] font-semibold tracking-[-0.02em]">{title}</DrawerTitle>
          {children}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={(o) => onOpenChange(o)}>
      <DialogBackdrop className="fixed inset-0 bg-[var(--scrim)] transition-opacity duration-200 ease-out data-starting-style:opacity-0 data-ending-style:opacity-0" />
      <DialogContent className="fixed top-1/2 left-1/2 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[14px] bg-bg p-6 text-fg [box-shadow:var(--shadow-dialog)] outline-none transition-[opacity,scale] duration-200 ease-out data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0">
        <DialogTitle className="text-[18px] font-semibold tracking-[-0.02em]">{title}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
