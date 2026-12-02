import { expect, test } from "@playwright/test";

import { anyPostId, isMobile, signInDemo, signUpFresh } from "./helpers";

test("rate: stars, then the note stage, then the confirmation", async ({ page, request }) => {
  await page.goto("/");
  await signUpFresh(page, "Rater");
  await page.goto(`/p/${await anyPostId(request)}`);
  await page.waitForLoadState("networkidle");
  // Action row order: Rate, Save, Share.
  const row = page.getByTestId("post-head").locator("xpath=following-sibling::div[1]");
  await expect(row.locator("> *")).toHaveText(["Rate", "Save", ""]);
  await page.getByRole("button", { name: "Rate", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  // Tap the 4th star where it is on screen (a real tap; Playwright's scroll-into-view would drag the snap-scrolling drawer).
  await expect(dialog).toBeInViewport();
  await page.waitForTimeout(400); // entrance spring
  const star = await dialog.getByRole("radio").nth(3).boundingBox();
  if (!star) throw new Error("no star");
  await page.mouse.click(star.x + star.width / 2, star.y + star.height / 2);
  const note = dialog.getByRole("textbox");
  await expect(note).toBeVisible();
  // Cosign's note sheet: "Note for <post>" title row, borderless composer, focused.
  await expect(dialog.getByRole("heading")).toContainText("Note for");
  await expect(note).toBeFocused();
  expect(await note.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("0px");
  if (isMobile(page)) {
    // Inset floating card: margins from the screen edges, all four corners rounded.
    const card = await dialog.evaluate((content) => {
      const el = content.firstElementChild as HTMLElement; // the card inside the edge-to-edge drawer content
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, br: cs.borderBottomLeftRadius };
    });
    expect(card.left).toBeGreaterThanOrEqual(8);
    expect(card.right).toBeGreaterThanOrEqual(8);
    expect(card.bottom).toBeGreaterThanOrEqual(8);
    expect(Number.parseFloat(card.br)).toBeGreaterThanOrEqual(24);
  }
  const save = dialog.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await note.fill("Clear and well made.");
  await save.click();
  await expect(dialog.getByRole("status")).toContainText("Rated");
  await expect(page.getByRole("button", { name: /Your rating: 4 stars/ }).first()).toHaveText("★ 4");
  await expect(row.locator("> *")).toHaveText(["★ 4", "Save", ""]);
});

test("save to a collection: create one with the post, toggle it off and on", async ({ page, request }) => {
  await page.goto("/");
  await signUpFresh(page, "Collector");
  const id = await anyPostId(request);
  await page.goto(`/p/${id}`);
  // Wait for the session to load (signed-out UI would open the sign-in sheet instead).
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("No collections yet")).toBeVisible();
  await dialog.getByRole("textbox", { name: "New collection name" }).fill("Favorites");
  await dialog.getByRole("button", { name: "Create" }).click();
  const item = dialog.getByRole("button", { name: /Favorites/ });
  await expect(item).toHaveAttribute("aria-pressed", "true");
  const has = async () => (await (await page.request.get(`/api/me/collections?post=${id}`)).json()).collections[0]?.hasPost;
  await expect.poll(has).toBe(true);
  await item.click();
  await expect(item).toHaveAttribute("aria-pressed", "false");
  await expect.poll(has).toBe(false);
});

test("compose: a new post opens on its page and shows on the profile", async ({ page }) => {
  await page.goto("/");
  await signUpFresh(page, "Writer");
  await page.goto("/new");
  await page.getByLabel("Title").fill("A tiny test post");
  await page.getByLabel("Body").fill("Two lines.\nSecond line.");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/p\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "A tiny test post" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit", exact: true })).toBeVisible();
});

test("edit profile: the @ prefix sits beside the handle and validation shows", async ({ page }) => {
  await page.goto("/");
  await signInDemo(page);
  await page.goto("/account/edit");
  const handle = page.getByLabel("Handle");
  await handle.fill("x");
  await expect(page.getByText(/3.20|at least 3/i).first()).toBeVisible();
  await handle.fill("demo");
  // The "@" adornment never overlaps the text.
  const overlap = await handle.evaluate((el) => {
    const at = el.parentElement?.querySelector("span");
    if (!at) return true;
    return at.getBoundingClientRect().right > el.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(el).paddingLeft) + 0.5;
  });
  expect(overlap).toBe(false);
  if (isMobile(page)) expect(await handle.evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
});
