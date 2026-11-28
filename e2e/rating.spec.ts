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
  await page.getByRole("button", { name: "Rate", exact: true }).first().click();
  await page.getByRole("dialog").getByRole("radio").nth(3).click();
  const note = page.getByPlaceholder("What made it worth reading?");
  await expect(note).toBeVisible();
  await note.fill("Clear and well argued.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Rated", { exact: true })).toBeVisible();
  // The action row now shows the rating, tappable to change it.
  await expect(page.getByRole("button", { name: /Your rating: 4 stars/ }).first()).toBeVisible();
});

test("save for later: toggles and persists", async ({ page, request }) => {
  await page.goto("/");
  await signUpFresh(page, "Shelver");
  const id = await anyArticleId(request);
  await page.goto(`/a/${id}`);
  // Wait for the session to load (signed-out UI would open the sign-in sheet instead of saving).
  await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  const want = page.getByRole("button", { name: /^Save( for later)?$/ }).first();
  await want.click();
  await expect.poll(async () => (await (await page.request.get(`/api/articles/${id}`)).json()).myStatus).toBe("want");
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
