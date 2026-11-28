/*
 * App-wide toasts. Tiny, dependency-free, and reserved for errors, undo and effects the
 * user can't see (e.g. "Link copied"). If the result of an action is visible, don't toast.
 *
 * Placement: centered inside the content shell (same gutters as the page, safe-area aware),
 * max 360px wide, above the mobile tab bar. Auto-dismisses after ~3s; pressing pauses the
 * timer; tap or swipe dismisses. Enters/leaves with a 200ms fade + small slide (fade only
 * under reduced motion).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Item = { id: number; title: string; description?: string; leaving?: boolean };

const DURATION = 3000;
const EXIT_MS = 200;
let items: Item[] = [];
let nextId = 1;
const subs = new Set<() => void>();
const emit = () => {
  for (const s of subs) s();
};
const subscribe = (cb: () => void) => {
  subs.add(cb);
  return () => subs.delete(cb);
};

export function notify(title: string, description?: string) {
  // Same message twice in a row replaces the old one instead of stacking.
  items = [...items.filter((t) => t.title !== title).slice(-1), { id: nextId++, title, description }];
  emit();
}

function dismiss(id: number) {
  if (!items.some((t) => t.id === id && !t.leaving)) return;
  items = items.map((t) => (t.id === id ? { ...t, leaving: true } : t));
  emit();
  setTimeout(() => {
    items = items.filter((t) => t.id !== id);
    emit();
  }, EXIT_MS);
}

/** Test hook: the current toasts. */
export const _toasts = () => items;

function ToastView({ t }: { t: Item }) {
  const [entered, setEntered] = useState(false);
  const [dragX, setDragX] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const remaining = useRef(DURATION);
  const timer = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);

  const run = () => {
    window.clearTimeout(timer.current);
    startedAt.current = Date.now();
    timer.current = window.setTimeout(() => dismiss(t.id), remaining.current);
  };
  const pause = () => {
    window.clearTimeout(timer.current);
    remaining.current = Math.max(800, remaining.current - (Date.now() - startedAt.current));
  };
  /* oxlint-disable react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies -- start the timer once per toast (run() closes over refs only). */
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true));
    run();
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(timer.current);
    };
  }, []);
  /* oxlint-enable react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies */

  const shown = entered && !t.leaving;
  return (
    <button
      type="button"
      data-toast=""
      data-state={shown ? "open" : "closed"}
      aria-label={`${t.title}${t.description ? `. ${t.description}` : ""}. Dismiss`}
      className="toast pointer-events-auto w-full touch-pan-y rounded-[var(--radius-lg)] bg-fg px-4 py-3 text-left text-[14px] text-bg [box-shadow:var(--shadow-dialog)]"
      style={dragX ? { translate: `${dragX}px 0`, opacity: Math.max(0, 1 - Math.abs(dragX) / 160), transition: "none" } : undefined}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
        pause();
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const dx = e.clientX - start.current.x;
        if (Math.abs(dx) > 6) setDragX(dx);
      }}
      onPointerUp={(e) => {
        const dx = start.current ? e.clientX - start.current.x : 0;
        const dy = start.current ? e.clientY - start.current.y : 0;
        start.current = null;
        setDragX(0);
        // Tap, or a swipe sideways/down: dismiss. Anything else resumes the timer.
        if ((Math.abs(dx) < 6 && Math.abs(dy) < 6) || Math.abs(dx) > 60 || dy > 30) dismiss(t.id);
        else run();
      }}
      onPointerCancel={() => {
        start.current = null;
        setDragX(0);
        run();
      }}
    >
      <span className="block font-medium">{t.title}</span>
      {t.description && <span className="mt-0.5 block opacity-75">{t.description}</span>}
    </button>
  );
}

export function Toaster() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => items,
  );
  return (
    <section
      aria-label="Notifications"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+12px)] z-50 md:bottom-6"
    >
      <div className="shell flex flex-col items-center gap-2 pr-[max(var(--gutter),env(safe-area-inset-right))] pl-[max(var(--gutter),env(safe-area-inset-left))]">
        <div className="flex w-full max-w-[360px] flex-col gap-2">
          {list.map((t) => (
            <ToastView key={t.id} t={t} />
          ))}
        </div>
      </div>
    </section>
  );
}
