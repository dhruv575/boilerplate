/**
 * Static skill checks over files the linter does not parse (CSS, HTML, public/, docs) and
 * cross-file facts. Test titles start with the checklist id they enforce (lint/coverage.json).
 */
import { describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";

import { files, read } from "./static";

const css = read("src/client/styles/app.css");
const tokens = read("src/client/styles/tokens.css");
const html = read("index.html");
const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1] ?? "";

describe("react-design", () => {
  it("separators: no middle dot or bullet in CSS, HTML, public/ or docs the linter does not parse", () => {
    const bad = [...files("src", /\.(css|html|json|svg|md)$/), ...files("public", /\.(html|json|svg|txt|webmanifest|xml)$/), "index.html"].filter((f) =>
      /[\u00B7\u2022\u2219\u22C5]/.test(read(f)),
    );
    expect(bad, 'use <Sep /> in JSX and " | " in strings').toEqual([]);
  });

  it("D12 one easing token and no `transition: all` in CSS", () => {
    expect(css).not.toMatch(/transition:\s*all\b/);
    expect(tokens).toMatch(/--ease:\s*cubic-bezier/);
  });

  it("D13 focus is visible: a global :focus-visible ring and no bare outline removal", () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid/);
    // Allowed: .note-field:focus swaps the ring for a strong border; .note-bare is the card sheet's only field (caret-only composer, ui U26).
    const ok = /note-field:focus|note-bare$/;
    const removed = [...css.matchAll(/([^{}]+)\{[^}]*outline:\s*(none|0)\b[^}]*\}/g)]
      .map((m) => m[1]!.replace(/\/\*[\s\S]*?\*\//g, "").trim())
      .filter((sel) => !ok.test(sel));
    expect(removed).toEqual([]);
  });
});

describe("web-responsiveness", () => {
  it("R2 skeleton theme is static: one SkeletonTheme with no animation and zero reveal", () => {
    const sk = read("src/client/ui/skeleton.tsx");
    expect(sk).toMatch(/animation[^\n]*none|animation:\s*"none"|animate=\{false\}|shimmer[^\n]*false/i);
    expect(read("src/client/components/Layout.tsx")).toMatch(/<SkeletonTheme>/);
  });

  it("R12 fonts are self-hosted with font-display: swap in three weights, no font CDNs", () => {
    const faces = [...tokens.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);
    // Geist in three weights; Geist Mono (same weights) is only downloaded when a theme selects it.
    expect(faces.filter((f) => /font-family:\s*"Geist";/.test(f)).length).toBe(3);
    expect(faces.length).toBe(6);
    for (const f of faces) {
      expect(f).toMatch(/font-display:\s*swap/);
      expect(f).toMatch(/url\("\.\.\/\.\.\/\.\.\/node_modules\/geist\//);
    }
    expect(html + css + tokens).not.toMatch(/fonts\.(googleapis|gstatic)|use\.typekit|fonts\.bunny/);
  });

  it("R14 routes are code-split: every page loads through a lazy route", () => {
    const main = read("src/client/main.tsx");
    for (const p of files("src/client/pages", /\.tsx$/)) {
      const name = p.split("/").pop()!.replace(".tsx", "");
      if (name === "Search") continue; // in the main bundle on purpose (mobile-web M2: synchronous focus)
      expect(main, `${name} should load via lazy: page(() => import("./pages/${name}"))`).toMatch(new RegExp(`import\\("\\./pages/${name}"\\)`));
      expect(main).not.toMatch(new RegExp(`^import [^\\n]*from "\\./pages/${name}"`, "m"));
    }
  });

  it("R15 sheets and toasts load on demand", () => {
    const layout = read("src/client/components/Layout.tsx");
    expect(layout).toMatch(/import\("\.\/sheets"\)/);
    expect(layout).not.toMatch(/^import [^\n]*from "\.\/sheets"/m);
    // The toaster stays in chrome but is tiny: no UI SDK or motion in it.
    expect(read("src/client/ui/Toaster.tsx")).not.toMatch(/from "(@ui-sdk|motion)/);
  });

  it("R18 safe areas: viewport-fit=cover; header uses the top inset; the tab bar the bottom inset", () => {
    expect(viewport).toContain("viewport-fit=cover");
    const layout = read("src/client/components/Layout.tsx");
    expect(css).toMatch(/@utility pt-safe-\* \{[^}]*env\(safe-area-inset-top\)/);
    expect(read("src/client/pages/Account.tsx")).toMatch(/pt-safe-\d+/);
    expect(layout).toMatch(/<nav[^>]*fixed[^>]*bottom-0[^>]*pb-safe-\d+/);
  });
});

describe("mobile-web", () => {
  it("M3 zoom is never disabled (no maximum-scale / user-scalable=no)", () => {
    expect(viewport).not.toMatch(/maximum-scale|user-scalable\s*=\s*no/);
  });

  it("M4 viewport resizes content for the keyboard", () => {
    expect(viewport).toContain("interactive-widget=resizes-content");
  });

  it("M6 press feedback on :active (scale), hover never the only affordance", () => {
    expect(css).toMatch(/\.press:active[^{]*\{[^}]*scale/);
  });

  it("M7 controls: touch-action manipulation, no tap highlight, no text selection", () => {
    expect(css).toMatch(/touch-action:\s*manipulation/);
    expect(css).toMatch(/-webkit-tap-highlight-color:\s*transparent/);
    expect(css).toMatch(/user-select:\s*none/);
  });

  it("M8 gesture surfaces set touch-action and capture the pointer", () => {
    const crop = read("src/client/components/avatar-editor.tsx");
    expect(crop).toMatch(/touch-none/);
    expect(crop).toMatch(/setPointerCapture/);
  });

  it("M9 sheets: fling dismissal, dvh cap, internal scroll and a pinned footer", () => {
    const sheet = read("src/client/ui/Sheet.tsx");
    expect(sheet + read("src/client/styles/app.css")).toMatch(/minFlingVelocity|max-h-drawer|max-h-card-sheet/);
    expect(sheet).toMatch(/overflow-y-auto overscroll-contain/);
    expect(sheet).toMatch(/footer/);
    expect(css).toMatch(/@utility max-h-drawer \{[^}]*100dvh/);
  });

  it("M10 inner scrollers contain overscroll; no horizontal swipe handlers on page containers", () => {
    expect(css).toMatch(/\[data-scroll-lock\]\s*\{[^}]*overscroll-behavior:\s*contain/);
    for (const p of files("src/client/pages", /\.tsx$/)) expect(read(p), p).not.toMatch(/onTouchMove|onSwipe|onPan/);
  });

  it("M12 theme-color per scheme, re-pointed by applyTheme; manifest and apple-touch-icon are static files", () => {
    expect(html).toMatch(/name="theme-color"[^>]*prefers-color-scheme: light/);
    expect(html).toMatch(/name="theme-color"[^>]*prefers-color-scheme: dark/);
    expect(read("src/client/lib/theme.ts")).toMatch(/theme-color/);
    for (const f of ["public/manifest.webmanifest", "public/apple-touch-icon.png", "public/icon-192.png", "public/icon-512.png"])
      expect(existsSync(f), f).toBe(true);
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    expect(manifest.icons.length).toBeGreaterThan(0);
    // run_worker_first must not swallow the static files.
    const wrangler = read("wrangler.jsonc");
    expect(wrangler).toMatch(/run_worker_first/);
    for (const f of ["manifest.webmanifest", "apple-touch-icon.png", "favicon.svg"]) expect(wrangler).toContain(`"!/${f}"`);
  });

  it("M18 hardware-only checks are listed as needing a device in the audit", () => {
    expect(read("docs/audit/mobile-web.md")).toMatch(/needs device/i);
  });

  it("M19 missing assets are 404s, never the HTML shell", () => {
    expect(read("wrangler.jsonc")).toMatch(/"not_found_handling":\s*"none"/);
  });
});
