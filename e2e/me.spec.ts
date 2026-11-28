import { expect, test } from "@playwright/test";
import { signInDemo } from "./helpers";

test("me page: actions row with settings gear; activity above the checklist; settings screen", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/account");
  const share = page.getByRole("button", { name: "Share", exact: true });
  const edit = page.getByRole("link", { name: "Edit", exact: true });
  const requests = page.getByRole("link", { name: /^Requests/ });
  const gear = page.getByRole("link", { name: "Settings" });
  await expect(gear).toBeVisible();
  // One row, same height: [Share] [Edit] [Requests] [gear].
  const boxes = await Promise.all([share, edit, requests, gear].map((l) => l.boundingBox()));
  for (const b of boxes) {
    expect(Math.abs((b?.y ?? 0) - (boxes[3]?.y ?? 0))).toBeLessThan(2);
    expect(Math.round(b?.height ?? 0)).toBe(Math.round(boxes[0]?.height ?? 0));
  }
  // The separate Friends card is gone.
  await expect(page.getByText("Requests and friends")).toHaveCount(0);
  // Stats: read, ratings, following, friends on one line; no notes.
  const stats = page.locator("header dl > *");
  await expect(stats).toHaveCount(4);
  await expect(page.locator("header dl")).not.toContainText("notes");
  const ys = await stats.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(1);
  await page
    .getByRole("link", { name: /ratings/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/u\/[^/]+\/ratings$/);
  await expect(page.getByRole("heading", { name: /ratings$/ })).toBeVisible();
  await page.goBack();
  await requests.click();
  await expect(page).toHaveURL(/\/friends$/);
  await page.goBack();
  // Settings no longer on the Me page.
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  // Recent activity comes before the profile checklist.
  const recent = await page.getByRole("heading", { name: "Recent activity" }).boundingBox();
  const checklist = page.getByText(/Finish your profile|profile is complete/i).first();
  if (await checklist.count()) expect((await checklist.boundingBox())?.y ?? 0).toBeGreaterThan(recent?.y ?? 0);

  await gear.click();
  await expect(page).toHaveURL(/\/account\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test("public profile, signed out: the sign-up card comes after the shelves; Add friend asks to sign up", async ({ page }) => {
  await page.goto("/u/demo");
  await expect(page.getByRole("heading", { name: /Follow what .* reads/ })).toBeVisible();
  const cta = await page.getByRole("heading", { name: /Follow what .* reads/ }).boundingBox();
  const tabs = await page.getByRole("tablist", { name: "Shelf" }).boundingBox();
  expect(cta?.y ?? 0).toBeGreaterThan(tabs?.y ?? 0);
  await expect(page.locator("header dl")).not.toContainText("notes");
  await page.getByRole("button", { name: /Add friend/ }).click();
  await expect(page.getByRole("dialog")).toContainText(/Sign up to add .* as a friend/);
});
