import { createToaster, Toast, ToastDescription, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";

/** App-wide toaster (UI SDK). Call `notify("Saved")` from anywhere. */
export const toaster = createToaster();

export function notify(title: string, description?: string) {
  toaster(title, description ? { description } : undefined);
}

export function Toaster() {
  return (
    <ToastRegion
      toaster={toaster}
      className="fixed bottom-[calc(var(--tabbar-h)+16px)] left-1/2 z-50 flex w-[min(360px,calc(100vw-32px))] -translate-x-1/2 flex-col gap-2 md:bottom-6"
    >
      {() => (
        <Toast className="rounded-[var(--radius-lg)] bg-fg px-4 py-3 text-[14px] text-bg [box-shadow:var(--shadow-dialog)] transition-[opacity,translate] duration-200 ease-out data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:opacity-0">
          <ToastTitle className="font-medium" />
          <ToastDescription className="mt-0.5 opacity-75" />
        </Toast>
      )}
    </ToastRegion>
  );
}
