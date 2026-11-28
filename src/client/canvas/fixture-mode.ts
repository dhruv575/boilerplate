/*
 * Fixture mode (dev only): a canvas frame loads a real route with `?fixture=<name>` and this
 * module answers its /api/* requests from fixtures.ts by wrapping window.fetch before the
 * app boots. Production code paths are untouched; main.tsx only imports this behind
 * import.meta.env.DEV.
 *
 * Extra frame params:
 *   sheet=<name>  open a sheet after the page settles (clicks its real trigger)
 *   frame=<id>    report ready / console errors / horizontal overflow to the board
 */
import { applyState, CHANNEL, type ChannelMsg, type FrameReport, loadDraft } from "./channel";
import { type FixtureName, resolveFixture } from "./fixtures";

/** Sheet name -> the accessible names of its trigger, in order (each step waits for the previous). */
export const SHEETS: Record<string, string[]> = {
  rate: ["Rate"],
  note: ["Rate", "4 stars: Really liked it"],
  signin: ["Sign in"],
  "add-publication": ["Add a publication by URL"],
};

const errors: string[] = [];
let pending = 0;
let lastActivity = performance.now();

function installFetch(f: FixtureName) {
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/") || url.pathname.startsWith("/api/img/")) return real(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const r = resolveFixture(f, method, url.pathname.slice(4) + url.search);
    if (r === "pending") {
      // Loading screens: never settle (but honour aborts, as a real request would).
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
    }
    pending++;
    return new Promise<Response>((resolve) =>
      setTimeout(() => {
        pending--;
        lastActivity = performance.now();
        resolve(new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } }));
      }, 20),
    );
  };
}

function captureErrors() {
  const orig = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    errors.push(
      args
        .map((a) => (a instanceof Error ? a.message : String(a)))
        .join(" ")
        .slice(0, 300),
    );
    orig(...args);
  };
  window.addEventListener("error", (e) => errors.push(String(e.message)));
  window.addEventListener("unhandledrejection", (e) => errors.push(`Unhandled: ${String((e.reason as Error)?.message ?? e.reason)}`));
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};
function findTrigger(name: string): HTMLElement | null {
  const els = [...document.querySelectorAll<HTMLElement>("button, a, [role=radio]")];
  return els.find((el) => visible(el) && (el.getAttribute("aria-label") === name || el.textContent?.trim() === name)) ?? null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function settle(maxMs = 6000) {
  const start = performance.now();
  while (performance.now() - start < maxMs) {
    await sleep(100);
    if (pending === 0 && performance.now() - lastActivity > 400 && document.querySelector("main, h1")) return;
  }
}

async function openSheet(steps: string[]) {
  for (const [step, name] of steps.entries()) {
    let el: HTMLElement | null = null;
    for (let i = 0; i < 80 && !el; i++) {
      el = findTrigger(name);
      // A slow frame can swallow the previous click (sheet chunk still loading): click it again.
      if (!el && step > 0 && i % 20 === 19) findTrigger(steps[step - 1]!)?.click();
      if (!el) await sleep(100);
    }
    if (!el) {
      errors.push(`Canvas: no trigger named "${name}" for sheet.`);
      return;
    }
    el.click();
    await sleep(500);
  }
  await sleep(600); // entrance animation
}

/** Start fixture mode. Must run before the router and the query client make requests. */
export function startFixtureMode(f: FixtureName, params: URLSearchParams) {
  installFetch(f);
  captureErrors();
  // Version-skew screen: one reload already "happened" for this build, so a chunk error shows the screen.
  try {
    sessionStorage.setItem("stxcks-reloaded-for:dev", "1");
  } catch {
    /* no storage */
  }
  const draft = loadDraft();
  if (draft) applyState(draft);
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e: MessageEvent<ChannelMsg>) => {
    if (e.data.type === "state") applyState(e.data.state);
  };
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage has no targetOrigin (same-origin by definition)
  ch.postMessage({ type: "hello" } satisfies ChannelMsg);

  const id = params.get("frame");
  const sheet = params.get("sheet");
  void (async () => {
    await settle();
    if (f === "error") await sleep(3500); // TanStack Query retries 5xx twice before the error screen
    if (sheet && SHEETS[sheet]) {
      await openSheet(SHEETS[sheet]);
      await settle(3000);
    }
    if (!id || window.parent === window) return;
    // Failed subresources (404 images, fonts) never reach console.error; read them from Resource Timing.
    for (const r of performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      if ((r.responseStatus ?? 0) >= 400) errors.push(`HTTP ${r.responseStatus}: ${r.name}`);
    const report: FrameReport = {
      source: CHANNEL,
      id,
      status: "ready",
      errors,
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      height: document.documentElement.scrollHeight,
    };
    window.parent.postMessage(report, location.origin);
  })();
}
