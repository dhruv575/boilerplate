import { type Browser, expect, type Page, test } from "@playwright/test";

import { anyArticleId, isMobile, ORIGIN } from "./helpers";

async function newReader(browser: Browser, name: string, use: { viewport: { width: number; height: number } | null; colorScheme?: string }) {
  const ctx = await browser.newContext({ baseURL: ORIGIN, viewport: use.viewport ?? undefined, colorScheme: use.colorScheme as "dark" | "light" });
  const page = await ctx.newPage();
  await page.goto("/");
  const email = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  const res = await page.request.post("/api/auth/sign-up/email", { data: { email, password: "password123", name }, headers: { origin: ORIGIN } });
  expect(res.ok()).toBeTruthy();
  const me = await (await page.request.get("/api/me/profile")).json();
  return { page, handle: me.user.handle as string };
}

const onMe = async (page: Page) => {
  if (isMobile(page)) await page.getByRole("navigation").getByRole("link", { name: /Me/ }).click();
  else await page.goto("/account");
};

test("A requests B, B accepts from the inbox, both are friends, A's rating shows on B's article", async ({ browser, page: first, request }) => {
  const viewport = first.viewportSize();
  const mobile = isMobile(first);
  const a = await newReader(browser, "Ada Lovelace", { viewport, colorScheme: mobile ? "dark" : "light" });
  const b = await newReader(browser, "Bo Reader", { viewport, colorScheme: mobile ? "dark" : "light" });

  // A: Add friend -> Requested (instantly).
  await a.page.goto(`/u/${b.handle}`);
  await a.page.getByRole("button", { name: "Add friend" }).click();
  await expect(a.page.getByRole("button", { name: /Requested/ })).toBeVisible();

  // B: badge on Me, inbox, Accept.
  await b.page.goto("/");
  await expect(b.page.getByText(/new friend request/).first()).toBeAttached();
  await onMe(b.page);
  await b.page
    .getByRole("link", { name: /^Requests/ })
    .first()
    .click();
  await expect(b.page).toHaveURL(/\/friends$/);
  await b.page.getByRole("button", { name: "Accept" }).click();
  await expect(b.page.getByRole("button", { name: /Friends ✓/ })).toBeVisible();
  await expect(b.page.getByText("No requests right now.")).toBeVisible();

  // A sees B as a friend.
  await a.page.reload();
  await expect(a.page.getByRole("button", { name: /Friends ✓/ })).toBeVisible();

  // A rates an article; B sees it under "Rated by your friends".
  const id = await anyArticleId(request);
  const r = await a.page.request.put(`/api/articles/${id}/rating`, { data: { stars: 4, note: "Great read" }, headers: { origin: ORIGIN } });
  expect(r.ok()).toBeTruthy();
  await b.page.goto(`/a/${id}`);
  const section = b.page.locator("section", { has: b.page.getByRole("heading", { name: "Rated by your friends" }) });
  await expect(section).toContainText("Ada Lovelace");
  await expect(section).toContainText("Great read");

  await a.page.context().close();
  await b.page.context().close();
});
