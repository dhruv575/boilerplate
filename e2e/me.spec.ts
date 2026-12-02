import { expect, test } from "@playwright/test";

import { signInDemo } from "./helpers";

test("me page: one action row with the settings gear; posts above the checklist; settings screen", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/account");
  const newPost = page.getByRole("link", { name: "New post" }).last();
  const edit = page.getByRole("link", { name: "Edit profile", exact: true });
  const share = page.getByRole("button", { name: "Share profile" });
  const gear = page.getByRole("link", { name: "Settings" });
  await expect(gear).toBeVisible();
  // One row, same height: [New post] [Edit profile] [share] [gear].
  const boxes = await Promise.all([newPost, edit, share, gear].map((l) => l.boundingBox()));
  for (const b of boxes) {
    expect(Math.abs((b?.y ?? 0) - (boxes[3]?.y ?? 0))).toBeLessThan(2);
    expect(Math.round(b?.height ?? 0)).toBe(Math.round(boxes[0]?.height ?? 0));
  }
  // Stats: posts, followers, following on one line.
  const stats = page.locator("header ul[aria-label=Stats] > li");
  await expect(stats).toHaveCount(3);
  const ys = await stats.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(1);
  await page
    .getByRole("link", { name: /followers?$/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/u\/[^/]+\/followers$/);
  await page.goBack();
  // Settings are not on the Me page.
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  const posts = await page.getByRole("heading", { name: "Posts" }).boundingBox();
  const checklist = page.getByText(/Finish your profile/i).first();
  if (await checklist.count()) expect((await checklist.boundingBox())?.y ?? 0).toBeGreaterThan(posts?.y ?? 0);

  await gear.click();
  await expect(page).toHaveURL(/\/account\/settings$/);
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page).toHaveURL(/\/account$/);
});

test("public profile, signed out: the sign-up card comes after the sections; Follow asks to sign up", async ({ page }) => {
  await page.goto("/u/demo");
  const cta = page.getByRole("heading", { name: /^Follow / });
  await expect(cta).toBeVisible();
  const ratings = await page.getByRole("heading", { name: "Recent ratings" }).boundingBox();
  expect((await cta.boundingBox())?.y ?? 0).toBeGreaterThan(ratings?.y ?? 0);
  await page.getByRole("button", { name: "Follow", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Sign up to follow people");
});

/** Section headings and the post links of each row, in order. */
async function profileStructure(page: import("@playwright/test").Page) {
  await expect(page.locator("[data-profile-section] h2").first()).toBeVisible();
  await expect(page.getByRole("status", { name: /Loading/ })).toHaveCount(0);
  await expect(page.locator('[data-profile-section] a[href^="/p/-"]')).toHaveCount(0); // skeleton sample rows gone
  return page.locator("[data-profile-section]").evaluateAll((els) =>
    els.map((el) => ({
      title: el.querySelector("h2")?.textContent,
      rows: [...el.querySelectorAll('a[href^="/p/"]:not([aria-hidden]), a[href^="/l/"]')].map((a) => a.getAttribute("href")),
    })),
  );
}

test("owner and visitor see the same profile: same header stats, sections and rows in the same order", async ({ page, browser }) => {
  await page.goto("/");
  await signInDemo(page);
  const handle = (await (await page.request.get("/api/session")).json()).user.handle as string;
  await page.goto("/account");
  const mine = await profileStructure(page);
  const myStats = await page.locator("header ul[aria-label=Stats] li span:last-child").allTextContents();
  await expect(page.getByRole("link", { name: "Edit profile", exact: true })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${handle}`);
  const theirs = await profileStructure(visitor);
  expect(theirs).toEqual(mine);
  expect(await visitor.locator("header ul[aria-label=Stats] li span:last-child").allTextContents()).toEqual(myStats);
  expect(mine.map((s) => s.title)).toEqual(["Posts", "Collections", "Recent ratings"]);
  expect(mine[0]?.rows.length).toBeGreaterThan(0);
  // Visitor extras only for the visitor.
  await expect(visitor.getByRole("button", { name: "Follow", exact: true })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Edit profile", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Follow", exact: true })).toHaveCount(0);
  await visitor.context().close();
});
