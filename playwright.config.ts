import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the production build served by `vite preview` (the real Worker in workerd,
 * local D1). Needs demo data: `bun run setup`.
 * Two projects: an iPhone-sized dark phone (Safari's toolbars eat ~180px, so 390x664) and
 * a light desktop.
 */
const PORT = 5173;
const SCHEMA_PORT = 5183;
const localWindows = process.platform === "win32" && !process.env.CI;

export default defineConfig({
  testDir: "e2e",
  // Removes the accounts E2E signs up, before and after the run (e2e/global-setup.ts).
  globalSetup: "./e2e/global-setup.ts",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // Locally on Windows use the installed Chrome; CI installs Playwright's Chromium.
    ...(localWindows ? { launchOptions: { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" } } : {}),
  },
  projects: [
    {
      name: "mobile",
      // e2e/canvas runs against the dev server (playwright.canvas.config.ts, `bun run e2e:canvas`).
      testIgnore: [/schema-(canvas|prod)\.spec\.ts/, /e2e[\\/]canvas[\\/]/],
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium", viewport: { width: 390, height: 664 }, colorScheme: "dark" },
    },
    {
      name: "desktop",
      testIgnore: [/schema-canvas\.spec\.ts/, /e2e[\\/]canvas[\\/]/],
      use: { browserName: "chromium", viewport: { width: 1280, height: 860 }, colorScheme: "light" },
    },
    // Real WebKit (iOS engine) for the scroll-stability checks only. layout-shift entries are Chromium-only;
    // here the document-height assertion does the work.
    {
      name: "mobile-webkit",
      testMatch: /layout-shift\.spec\.ts/,
      use: { ...devices["iPhone 13"], viewport: { width: 390, height: 664 }, colorScheme: "dark", launchOptions: {} },
    },
    // Dev-only schema canvas (/schema) needs the Vite dev server and its plugin.
    {
      name: "schema",
      testMatch: /schema-canvas\.spec\.ts/,
      use: { browserName: "chromium", baseURL: `http://localhost:${SCHEMA_PORT}`, viewport: { width: 1600, height: 1000 }, colorScheme: "light" },
    },
  ],
  webServer: [
    {
      command: `bunx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `bunx vite dev --port ${SCHEMA_PORT} --strictPort --bypass-lock`,
      url: `http://localhost:${SCHEMA_PORT}/__schema/layout`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
