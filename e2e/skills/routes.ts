import type { APIRequestContext, Page } from "@playwright/test";

/** Real paths for every screen, resolved from the seeded demo data. */
export async function routes(request: APIRequestContext) {
  const d = await (await request.get("/api/feed")).json();
  const p = d.trending[0] ?? d.latest[0];
  return {
    public: ["/", `/p/${p.id}`, "/u/demo", "/l/1", "/search"],
    signedIn: ["/account", "/account/edit", "/account/settings", "/new"],
    post: p.id as number,
  };
}

/** Wait for data and lazy chunks to settle (no skeleton status left in main). */
export async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page
    .locator("main [role=status].sr-only")
    .first()
    .waitFor({ state: "detached", timeout: 5000 })
    .catch(() => {});
}
