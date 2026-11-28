import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the production build served by `vite preview` (the real Worker in workerd,
 * local D1). Needs demo data: `bun run seed:demo` (CI uses the offline fixture).
 * Two projects: an iPhone-sized dark phone (Safari's toolbars eat ~180px, so 390x664) and
 * a light desktop.
 */
// Same origin as .dev.vars BETTER_AUTH_URL (Better Auth rejects other origins).
const PORT = 5173;
const localWindows = process.platform === "win32" && !process.env.CI;

export default defineConfig({
  testDir: "e2e",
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
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium", viewport: { width: 390, height: 664 }, colorScheme: "dark" },
    },
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1280, height: 860 }, colorScheme: "light" } },
  ],
  webServer: {
    command: `bunx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
