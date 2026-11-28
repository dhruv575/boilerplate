import { expect, test } from "@playwright/test";
import { signInDemo } from "./helpers";

test("me page: actions row with settings gear; activity above the checklist; settings screen", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/account");
  const share = page.getByRole("button", { name: "Share profile" });
  const edit = page.getByRole("link", { name: "Edit profile" });
  const gear = page.getByRole("link", { name: "Settings" });
  await expect(gear).toBeVisible();
  // One row, same height.
  const [s, e, g] = await Promise.all([share.boundingBox(), edit.boundingBox(), gear.boundingBox()]);
  expect(Math.abs((s?.y ?? 0) - (g?.y ?? 0))).toBeLessThan(2);
  expect(Math.abs((e?.y ?? 0) - (g?.y ?? 0))).toBeLessThan(2);
  expect(Math.round(g?.height ?? 0)).toBe(Math.round(s?.height ?? 0));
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
