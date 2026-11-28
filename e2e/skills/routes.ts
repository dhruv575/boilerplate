import type { APIRequestContext, Page } from "@playwright/test";

/** Real paths for every screen, resolved from the seeded demo data. */
export async function routes(request: APIRequestContext) {
  const d = await (await request.get("/api/discover")).json();
  const a = d.lead ?? d.top[0];
  return {
    public: ["/", `/a/${a.id}`, `/p/${a.publication.slug}`, `/c/${encodeURIComponent(a.publication.category)}`, "/u/demo", "/search"],
    signedIn: ["/me", "/following", "/account", "/account/edit", "/friends"],
    article: a.id as number,
    pubSlug: a.publication.slug as string,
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
