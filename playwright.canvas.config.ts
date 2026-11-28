import { defineConfig } from "@playwright/test";

/**
 * Design canvas E2E (`bun run e2e:canvas`): the canvas is dev-only, so this runs against
 * `vite dev` on its own port (the main suite runs against the production build).
 */
const PORT = 5174;
const localWindows = process.platform === "win32" && !process.env.CI;

export default defineConfig({
  testDir: "e2e/canvas",
  timeout: 300_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never", outputFolder: "playwright-report-canvas" }]] : [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1600, height: 1000 },
    colorScheme: "light",
    trace: "retain-on-failure",
    ...(localWindows ? { launchOptions: { executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" } } : {}),
  },
  webServer: {
    command: `bunx vite dev --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/__canvas/tokens`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
