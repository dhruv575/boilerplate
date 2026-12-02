import { type APIRequestContext, expect, type Page } from "@playwright/test";

export const ORIGIN = "http://localhost:5173";
export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 720;

/** Sign in as the seeded demo user (the cookie lands in the page's context). */
export async function signInDemo(page: Page) {
  const res = await page.request.post("/api/auth/sign-in/email", {
    data: { email: "demo@example.com", password: "starter-demo" },
    headers: { origin: ORIGIN },
  });
  expect(res.ok()).toBeTruthy();
}

/** A fresh account (the cookie lands in the page's context). */
export async function signUpFresh(page: Page, name = "E2E Person") {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  const res = await page.request.post("/api/auth/sign-up/email", {
    data: { email, password: "password123", name },
    // A fresh client IP per account, so the per-IP sign-up limit (5/min) doesn't trip the suite.
    headers: { origin: ORIGIN, "cf-connecting-ip": `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}` },
  });
  expect(res.ok()).toBeTruthy();
  return email;
}

/** A seeded post with a body and ratings (the Discover lead). */
export async function anyPostId(request: APIRequestContext): Promise<number> {
  const d = await (await request.get("/api/feed")).json();
  return (d.trending[0] ?? d.latest[0]).id;
}

/** Client-side navigation (so lazy route chunks load the way they do in a live tab). */
export async function softNavigate(page: Page, path: string) {
  await page.evaluate((h) => {
    history.pushState(null, "", h);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}
