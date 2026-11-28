/*
 * App-wide toasts. The UI SDK toast/popup layer is ~20 kB gz, so it loads when the
 * browser is idle (or on the first notify). Calls made before it loads are queued.
 */
import { lazy, Suspense, useEffect, useState } from "react";

const load = () => import("./toast-region");
const Region = lazy(() => load().then((m) => ({ default: m.ToastRegionView })));

let mountNow: (() => void) | null = null;

export function notify(title: string, description?: string) {
  mountNow?.();
  void load().then((m) => m.toaster(title, description ? { description } : undefined));
}

export function Toaster() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
    const id = idle(() => setReady(true));
    mountNow = () => setReady(true);
    return () => {
      mountNow = null;
      (window.cancelIdleCallback ?? clearTimeout)(id as number);
    };
  }, []);
  return ready ? (
    <Suspense fallback={null}>
      <Region />
    </Suspense>
  ) : null;
}
