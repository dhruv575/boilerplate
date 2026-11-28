import { expect, test } from "@playwright/test";

import { anyArticleId, isMobile, signInDemo, signUpFresh } from "./helpers";

test("new account: onboarding through to Discover", async ({ page }) => {
  await page.goto("/");
  await signUpFresh(page);
  await page.goto("/welcome");
  await page.getByRole("button", { name: "Continue" }).click(); // profile: handle is prefilled
  for (const t of ["Technology", "Science", "Culture"]) await page.getByRole("button", { name: t, exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /^(Skip|Follow \d+)$/ }).click();
  await page.getByRole("button", { name: /Skip and finish|Finish/ }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("rate: stars, then the note stage, then the confirmation", async ({ page, request }) => {
  await page.goto("/");
  await signUpFresh(page, "Rater");
  await page.goto(`/a/${await anyArticleId(request)}`);
  await page.waitForLoadState("networkidle");
  // Action row order: Rate, Read, Save for later, Share.
  const row = page.getByTestId("article-head").locator("xpath=following-sibling::div[1]");
  await expect(row.locator("> *")).toHaveText(["Rate", /^Read/, "Save for later", ""]);
  await page.getByRole("button", { name: "Rate", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  // Tap the 4th star where it is on screen (a real tap; Playwright's scroll-into-view would drag the snap-scrolling drawer).
  await expect(dialog).toBeInViewport();
  await page.waitForTimeout(400); // entrance spring
  const star = await dialog.getByRole("radio").nth(3).boundingBox();
  if (!star) throw new Error("no star");
  await page.mouse.click(star.x + star.width / 2, star.y + star.height / 2);
  const note = page.getByPlaceholder("What made this worth reading?");
  await expect(note).toBeVisible();
  // Cosign's note sheet: "Note for <article>" title row, borderless composer, focused.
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
  await note.fill("Clear and well argued.");
  await save.click();
  await expect(dialog.getByRole("status")).toContainText("Rated");
  // The action row now shows the rating; Save for later is untouched by rating (no "Read" state there).
  await expect(page.getByRole("button", { name: /Your rating: 4 stars/ }).first()).toHaveText("★ 4");
  await expect(row.locator("> *")).toHaveText(["★ 4", /^Read/, "Save for later", ""]);
});

test("save for later: toggles and persists", async ({ page, request }) => {
  await page.goto("/");
  await signUpFresh(page, "Shelver");
  const id = await anyArticleId(request);
  await page.goto(`/a/${id}`);
  // Wait for the session to load (signed-out UI would open the sign-in sheet instead of saving).
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  const want = page.locator("button[aria-pressed]").filter({ hasText: /^Save/ }).first();
  await want.click();
  await expect(want).toHaveText(/^Saved/);
  await expect.poll(async () => (await (await page.request.get(`/api/articles/${id}`)).json()).saved).toBe(true);
  // Rating it marks it Read and keeps the bookmark.
  await page.request.put(`/api/articles/${id}/rating`, { data: { stars: 3 }, headers: { origin: new URL(page.url()).origin } });
  await page.reload();
  await expect(page.getByRole("button", { name: /^Saved/ }).first()).toBeVisible();
  expect(await (await page.request.get(`/api/articles/${id}`)).json()).toMatchObject({ myStatus: "read", saved: true });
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
