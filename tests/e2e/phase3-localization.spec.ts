import { expect, test } from "@playwright/test";

const RUN_LIVE_E2E = process.env.RUN_LIVE_E2E === "1";

test.describe("Phase 3 Route Protection & Multilingual Rx", () => {
  test("redirects unauthenticated visitors away from Phase 3 routes", async ({ page }) => {
    const protectedRoutes = [
      "/settings/languages",
      "/settings/translations",
      "/settings/prescription",
      "/prescription-templates",
      "/prescription-templates/new",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("authenticated Phase 3 management pages load (requires live SQL Server Express)", async ({ page }) => {
    test.skip(
      !RUN_LIVE_E2E,
      "Skipped: set RUN_LIVE_E2E=1 against an isolated SQL Server Express test DB with migrations 001-006 applied.",
    );

    const email = process.env.E2E_ADMIN_EMAIL ?? "";
    const password = process.env.E2E_ADMIN_PASSWORD ?? "";
    expect(email).not.toBe("");
    expect(password).not.toBe("");

    await page.goto("/login");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/settings/languages");
    await expect(page.getByRole("heading", { name: /prescription languages/i })).toBeVisible();

    await page.goto("/settings/translations");
    await expect(page.getByRole("heading", { name: /translation management/i })).toBeVisible();

    await page.goto("/settings/prescription");
    await expect(page.getByRole("heading", { name: /clinic prescription branding/i })).toBeVisible();

    await page.goto("/prescription-templates");
    await expect(page.getByRole("heading", { name: /reusable prescription templates/i })).toBeVisible();
  });
});
