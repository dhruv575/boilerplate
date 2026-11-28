/*
 * The design canvas board (dev only, /canvas). One zoomable, pannable surface of real routes in
 * phone and desktop frames, grouped by section, with the theme panel docked on the right.
 *
 *   Zoom: + / - keys, ctrl/cmd + wheel or pinch, toolbar. Fit: 0. 100%: 1.
 *   Pan: wheel / two-finger scroll, drag (or space + drag while interacting), arrow keys.
 *   Interact (i): let pointer events into the frames.
 *   URL: ?section=<id> shows one section; ?device=phone|desktop one device.
 */
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";

import { Button, cx } from "../ui/primitives";
import { CHANNEL, type FrameReport } from "./channel";
import { type Device, DEVICES, frameUrl, type Scenario, SECTIONS, type Section } from "./scenarios";
import { useCanvasTheme } from "./theme-state";
import { ThemePanel } from "./ThemePanel";

const CONCURRENCY = 4;
const FRAME_TIMEOUT = 20_000;
const MIN_Z = 0.05;
const MAX_Z = 2;
const clamp = (z: number) => Math.min(MAX_Z, Math.max(MIN_Z, z));

const COMPONENTS: Section = {
  id: "components",
  title: "Component sheet",
  scenarios: [{ id: "components", label: "Every ui/ and shared component", path: "/canvas/components", fixture: "signed-in" }],
};
const ALL = [...SECTIONS, COMPONENTS];

interface Frame {
  id: string;
  s: Scenario;
  device: Device;
}

function FrameView({
  f,
  active,
  report,
  interact,
  onLoaded,
}: {
  f: Frame;
  active: boolean;
  report?: FrameReport | "timeout";
  interact: boolean;
  onLoaded: (id: string) => void;
}) {
  const d = DEVICES[f.device];
  const r = report && report !== "timeout" ? report : null;
  // The component sheet grows to its content; screens keep the device height.
  const height = f.s.id === "components" && r?.height ? Math.min(r.height, 3200) : d.height;
  const state = report === "timeout" ? "timeout" : r ? "ready" : active ? "loading" : "queued";
  return (
    <figure
      data-frame={f.id}
      data-state={state}
      data-errors={r?.errors.length ?? 0}
      data-error-text={r?.errors.join(" | ") || undefined}
      data-overflow={r?.overflow ? "true" : "false"}
      data-expect-errors={f.s.expectErrors ? "true" : undefined}
      className="grid content-start gap-3"
    >
      <figcaption className="text-28 text-muted">
        <span className="font-semibold text-fg">{f.s.label}</span> {d.label} {d.width}
        {r && r.errors.length > 0 && !f.s.expectErrors && (
          <span className="text-danger"> {r.errors.length === 1 ? "1 error" : `${r.errors.length} errors`}</span>
        )}
        {r?.overflow && <span className="text-danger"> overflows</span>}
      </figcaption>
      {/* oxlint-disable-next-line react/iframe-missing-sandbox -- dev-only frames of our own app: they must run scripts same-origin to share the board's BroadcastChannel and report back */}
      <iframe
        title={`${f.s.label} (${d.label})`}
        src={active ? frameUrl(f.s, f.device) : undefined}
        onLoad={() => active && onLoaded(f.id)}
        className={cx("block h-(--fh) w-(--fw) rounded-lg border border-line bg-bg", !interact && "pointer-events-none")}
        style={{ "--fw": `${d.width}px`, "--fh": `${height}px` } as CSSProperties}
      />
    </figure>
  );
}

export function Board() {
  const theme = useCanvasTheme();
  const [params] = useSearchParams();
  const only = params.get("section");
  const deviceParam = params.get("device");
  const devices = (Object.keys(DEVICES) as Device[]).filter((d) => !deviceParam || d === deviceParam);
  const sections = ALL.filter((s) => !only || s.id === only);
  const frames: Frame[] = sections.flatMap((sec) => sec.scenarios.flatMap((s) => devices.map((device) => ({ id: `${s.id}:${device}`, s, device }))));

  const [reports, setReports] = useState<Record<string, FrameReport | "timeout">>({});
  const doneCount = Object.keys(reports).length;
  const activeIds = new Set(frames.slice(0, doneCount + CONCURRENCY).map((f) => f.id));
  const allReady = doneCount >= frames.length;

  useEffect(() => {
    const onMsg = (e: MessageEvent<FrameReport>) => {
      if (e.origin !== location.origin || e.data?.source !== CHANNEL) return;
      setReports((r) => ({ ...r, [e.data.id]: e.data }));
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  const onLoaded = useCallback((id: string) => {
    setTimeout(() => setReports((r) => (r[id] ? r : { ...r, [id]: "timeout" })), FRAME_TIMEOUT);
  }, []);

  /* ---------- zoom and pan ---------- */
  const [view, setView] = useState({ x: 40, y: 40, z: 0.25 });
  const [interact, setInteract] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const viewport = useRef<HTMLDivElement | null>(null);
  const content = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const fit = useCallback(() => {
    const vp = viewport.current;
    const c = content.current;
    if (!vp || !c) return;
    const z = clamp(Math.min(vp.clientWidth / c.offsetWidth, vp.clientHeight / c.offsetHeight) * 0.96);
    setView({ z, x: (vp.clientWidth - c.offsetWidth * z) / 2, y: Math.max(16, (vp.clientHeight - c.offsetHeight * z) / 2) });
  }, []);
  const zoomBy = useCallback((factor: number, cx?: number, cy?: number) => {
    const vp = viewport.current;
    const px = cx ?? (vp?.clientWidth ?? 0) / 2;
    const py = cy ?? (vp?.clientHeight ?? 0) / 2;
    setView((v) => {
      const z = clamp(v.z * factor);
      return { z, x: px - ((px - v.x) * z) / v.z, y: py - ((py - v.y) * z) / v.z };
    });
  }, []);
  const setZoom = (z: number) => zoomBy(z / view.z);

  // Wheel needs a non-passive listener (preventDefault), so attach it on the element.
  const viewportRef = useCallback(
    (el: HTMLDivElement | null) => {
      viewport.current = el;
      if (!el) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
        else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
      };
      el.addEventListener("wheel", onWheel, { passive: false });
      return () => el.removeEventListener("wheel", onWheel);
    },
    [zoomBy],
  );
  const contentRef = useCallback(
    (el: HTMLDivElement | null) => {
      content.current = el;
      if (el) requestAnimationFrame(fit);
    },
    [fit],
  );

  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest("input, textarea, [contenteditable]");
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const step = 120;
      const keys: Record<string, () => void> = {
        "+": () => zoomBy(1.25),
        "=": () => zoomBy(1.25),
        "-": () => zoomBy(0.8),
        "0": fit,
        i: () => setInteract((x) => !x),
        ArrowLeft: () => setView((v) => ({ ...v, x: v.x + step })),
        ArrowRight: () => setView((v) => ({ ...v, x: v.x - step })),
        ArrowUp: () => setView((v) => ({ ...v, y: v.y + step })),
        ArrowDown: () => setView((v) => ({ ...v, y: v.y - step })),
      };
      if (e.key === " ") {
        setSpaceDown(true);
        e.preventDefault();
        return;
      }
      if (e.key === "1") {
        setView((v) => {
          const vp = viewport.current;
          const px = (vp?.clientWidth ?? 0) / 2;
          const py = (vp?.clientHeight ?? 0) / 2;
          return { z: 1, x: px - (px - v.x) / v.z, y: py - (py - v.y) / v.z };
        });
        return;
      }
      const fn = keys[e.key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    const up = (e: KeyboardEvent) => e.key === " " && setSpaceDown(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [fit, zoomBy]);

  const panning = spaceDown || !interact;
  return (
    <div className="fixed inset-0 flex bg-surface-subtle text-fg" data-board data-board-ready={allReady ? "true" : "false"}>
      <div className="relative min-w-0 flex-1">
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-line bg-bg p-1.5 shadow-dialog">
          <h1 className="px-2 text-14 font-semibold">Design canvas</h1>
          <Button size="sm" aria-label="Zoom out" onClick={() => zoomBy(0.8)}>
            −
          </Button>
          <span className="num w-12 text-center text-13 text-muted" data-zoom>
            {Math.round(view.z * 100)}%
          </span>
          <Button size="sm" aria-label="Zoom in" onClick={() => zoomBy(1.25)}>
            +
          </Button>
          <Button size="sm" onClick={fit}>
            Fit
          </Button>
          <Button size="sm" onClick={() => setZoom(1)}>
            100%
          </Button>
          <Button size="sm" variant={interact ? "primary" : "secondary"} aria-pressed={interact} onClick={() => setInteract((x) => !x)}>
            Interact
          </Button>
          <span className="px-2 text-13 text-muted" role="status">
            {doneCount}/{frames.length} frames
          </span>
        </div>
        <div
          ref={viewportRef}
          role="application"
          aria-label="Canvas: drag or scroll to pan, ctrl and scroll to zoom"
          className={cx("absolute inset-0 overflow-hidden", panning && "cursor-grab active:cursor-grabbing")}
          onPointerDown={(e) => {
            if (!panning || e.button !== 0) return;
            drag.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            drag.current = { x: e.clientX, y: e.clientY };
            setView((v) => ({ ...v, x: v.x + e.clientX - d.x, y: v.y + e.clientY - d.y }));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          <div
            ref={contentRef}
            data-board-content
            className="absolute top-0 left-0 grid w-max origin-top-left gap-40 p-20 transform-(--t)"
            style={{ "--t": `translate(${view.x}px, ${view.y}px) scale(${view.z})` } as CSSProperties}
          >
            {sections.map((sec) => (
              <section key={sec.id} aria-labelledby={`s-${sec.id}`} data-section={sec.id} className="grid gap-12">
                <h2 id={`s-${sec.id}`} className="text-(length:--hs) leading-none font-semibold tracking-n040" style={{ "--hs": "120px" } as CSSProperties}>
                  {sec.title}
                </h2>
                <div className="flex max-w-(--row) flex-wrap items-start gap-24" style={{ "--row": "9200px" } as CSSProperties}>
                  {sec.scenarios.map((s) => (
                    <div key={s.id} className="flex items-start gap-10" data-scenario={s.id}>
                      {devices.map((device) => {
                        const f = { id: `${s.id}:${device}`, s, device };
                        return (
                          <FrameView
                            key={f.id}
                            f={f}
                            active={activeIds.has(f.id)}
                            report={reports[f.id]}
                            interact={interact && !spaceDown}
                            onLoaded={onLoaded}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
      <ThemePanel theme={theme} />
    </div>
  );
}
