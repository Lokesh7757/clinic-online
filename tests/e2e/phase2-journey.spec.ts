import { expect, test } from "@playwright/test";

const RUN_LIVE_E2E = process.env.RUN_LIVE_E2E === "1";

test.describe("Phase 2 Route Protection & Journey", () => {
  test("redirects unauthenticated visitors away from Phase 2 operational routes", async ({ page }) => {
    const protectedRoutes = [
      "/dashboard",
      "/companies",
      "/medicines",
      "/diseases",
      "/symptoms",
      "/opd/new",
      "/opd/queue",
      "/inventory/stock",
      "/inventory/movements",
      "/dispensing",
      "/billing",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("complete doctor Phase 2 workflow (requires live SQL Server Express test DB)", async ({ page }) => {
    test.skip(
      !RUN_LIVE_E2E,
      "Skipped: set RUN_LIVE_E2E=1 against an isolated SQL Server Express test DB with migrations 001-005 applied.",
    );

    const email = process.env.E2E_DOCTOR_EMAIL ?? "";
    const password = process.env.E2E_DOCTOR_PASSWORD ?? "";
    expect(email, "E2E_DOCTOR_EMAIL is required when RUN_LIVE_E2E=1").not.toBe("");
    expect(password, "E2E_DOCTOR_PASSWORD is required when RUN_LIVE_E2E=1").not.toBe("");

    await page.goto("/login");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/companies");
    await expect(page.getByRole("heading", { name: /company master/i })).toBeVisible();

    await page.goto("/medicines");
    await expect(page.getByRole("heading", { name: /medicine master/i })).toBeVisible();

    await page.goto("/opd/new");
    await expect(page.getByRole("heading", { name: /register opd visit/i })).toBeVisible();

    await page.goto("/opd/queue");
    await expect(page.getByRole("heading", { name: /opd waiting queue/i })).toBeVisible();

    await page.goto("/inventory/stock");
    await expect(page.getByRole("heading", { name: /stock batches/i })).toBeVisible();

    await page.goto("/dispensing");
    await expect(page.getByRole("heading", { name: /medicine dispensing/i })).toBeVisible();

    await page.goto("/billing");
    await expect(page.getByRole("heading", { name: /invoices & payments/i })).toBeVisible();
  });
});
