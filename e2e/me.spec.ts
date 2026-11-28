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
  const stats = page.locator("header ul[aria-label=Stats] > li");
  await expect(stats).toHaveCount(4);
  await expect(page.locator("header ul[aria-label=Stats]")).not.toContainText("notes");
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

test("public profile, signed out: the sign-up card comes after the sections; Add friend asks to sign up", async ({ page }) => {
  await page.goto("/u/demo");
  await expect(page.getByRole("heading", { name: /Follow what .* reads/ })).toBeVisible();
  const cta = await page.getByRole("heading", { name: /Follow what .* reads/ }).boundingBox();
  const saved = await page.getByRole("heading", { name: "Saved for later" }).boundingBox();
  expect(cta?.y ?? 0).toBeGreaterThan(saved?.y ?? 0);
  await expect(page.locator("header ul[aria-label=Stats]")).not.toContainText("notes");
  await page.getByRole("button", { name: /Add friend/ }).click();
  await expect(page.getByRole("dialog")).toContainText(/Sign up to add .* as a friend/);
});

/** Section headings and the article links of each row, in order. */
async function profileStructure(page: import("@playwright/test").Page) {
  await expect(page.locator("[data-profile-section] h2").first()).toBeVisible();
  await expect(page.getByRole("status", { name: /Loading/ })).toHaveCount(0);
  await expect(page.locator('[data-profile-section] a[href^="/a/-"]')).toHaveCount(0); // skeleton sample rows gone
  return page.locator("[data-profile-section]").evaluateAll((els) =>
    els.map((el) => ({
      title: el.querySelector("h2")?.textContent,
      rows: [...el.querySelectorAll('a[href^="/a/"]:not([aria-hidden])')].map((a) => a.getAttribute("href")),
      stars: el.querySelectorAll("[data-stars], [aria-label*='star']").length,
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
  // Owner extras present.
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/u/${handle}`);
  const theirs = await profileStructure(visitor);
  expect(theirs).toEqual(mine);
  expect(await visitor.locator("header ul[aria-label=Stats] li span:last-child").allTextContents()).toEqual(myStats);
  expect(mine.map((s) => s.title)).toEqual(["Recent activity", "Saved for later"]);
  expect(mine[0]?.rows.length).toBeGreaterThan(0);
  // Visitor extras only for the visitor.
  await expect(visitor.getByRole("button", { name: /Add friend/ })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Add friend/ })).toHaveCount(0);
  await visitor.context().close();
});
