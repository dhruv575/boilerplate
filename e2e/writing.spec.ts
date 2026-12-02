import { expect, test } from "@playwright/test";

import { isMobile, signUpFresh } from "./helpers";

test("write: draft with live preview, publish, then it is public, on Home and in RSS", async ({ page, browser }) => {
  await page.goto("/");
  await signUpFresh(page, "E2E Writer");
  await page.goto("/new");
  const title = `A walk to the river ${Date.now().toString(36)}`;
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByRole("textbox", { name: /^Subtitle/ }).fill("Notes from an afternoon outside.");
  await page.locator("#body").fill("## The path\n\nIt was **muddy**.\n\n- boots\n- coat");
  if (isMobile(page)) await page.getByRole("radio", { name: "Preview" }).click();
  const preview = page.getByLabel("Preview");
  await expect(preview.locator("h2")).toHaveText("The path");
  await expect(preview.locator("strong")).toHaveText("muddy");

  // Save as a draft first: it lands in Your posts, and nobody else can read it.
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/me$/);
  const row = page.locator("section", { has: page.getByRole("heading", { name: /^Drafts/ }) }).getByRole("link", { name: title });
  await expect(row).toBeVisible();
  const href = (await row.getAttribute("href"))!; // /p/:id/edit
  const id = href.split("/")[2]!;
  const stranger = await browser.newContext();
  expect((await stranger.request.get(`/api/posts/${id}`)).status()).toBe(404);

  // Publish from the editor.
  await row.click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(title);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page).toHaveURL(new RegExp(`/p/${id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByTestId("post-body").locator("li")).toHaveCount(2);

  const visitor = await stranger.newPage();
  await visitor.goto(`/p/${id}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(title);
  expect(await visitor.locator('link[rel="canonical"]').getAttribute("href")).toMatch(new RegExp(`/p/${id}$`));
  await visitor.goto("/");
  await expect(visitor.getByRole("heading", { name: title }).first()).toBeVisible();
  expect(await (await stranger.request.get("/rss.xml")).text()).toContain(title);
  await stranger.close();
});

test("read: like and comment on a post, then delete the comment", async ({ page, request }) => {
  const id = (await (await request.get("/api/feed")).json()).latest[2].id as number;
  await page.goto("/");
  await signUpFresh(page, "E2E Reader");
  await page.goto(`/p/${id}`);
  const like = page.getByRole("button", { name: /^(Like|Unlike)/ });
  await expect(like).toHaveAttribute("aria-pressed", "false");
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: /^Unlike/ })).toHaveAttribute("aria-pressed", "true");

  const text = `Thanks for this ${Date.now().toString(36)}`;
  await page.getByLabel("Write a comment").fill(text);
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  const comment = page.locator("#comments li", { hasText: text });
  await expect(comment).toBeVisible();
  await comment.getByRole("button", { name: "Delete" }).click();
  await expect(comment).toHaveCount(0);
});
