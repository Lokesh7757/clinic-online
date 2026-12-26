import { expect, test } from "@playwright/test";

const RUN_LIVE_E2E = process.env.RUN_LIVE_E2E === "1";

test.describe("Phase 4 IPD Route Protection & Workflows", () => {
  test("redirects unauthenticated visitors away from all IPD routes", async ({ page }) => {
    const protectedRoutes = [
      "/ipd",
      "/ipd/admissions",
      "/ipd/admissions/new",
      "/ipd/wards",
      "/ipd/beds",
      "/ipd/medicine-orders",
      "/ipd/administrations",
      "/ipd/transfers",
      "/ipd/discharges",
      "/ipd/billing",
      "/ipd/reports",
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("authenticated IPD screens load (requires live SQL Server Express test DB)", async ({ page }) => {
    test.skip(
      !RUN_LIVE_E2E,
      "Skipped: set RUN_LIVE_E2E=1 against an isolated SQL Server Express test DB with migrations 001-007 applied.",
    );

    const email = process.env.E2E_DOCTOR_EMAIL ?? "";
    const password = process.env.E2E_DOCTOR_PASSWORD ?? "";
    expect(email).not.toBe("");
    expect(password).not.toBe("");

    await page.goto("/login");
    await page.getByLabel(/email/i).fill(email);
    await page.getByLabel(/password/i).fill(password);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/ipd");
    await expect(page.getByRole("heading", { name: /ipd dashboard/i })).toBeVisible();

    await page.goto("/ipd/wards");
    await expect(page.getByRole("heading", { name: /ward management/i })).toBeVisible();

    await page.goto("/ipd/beds");
    await expect(page.getByRole("heading", { name: /bed management/i })).toBeVisible();

    await page.goto("/ipd/admissions/new");
    await expect(page.getByRole("heading", { name: /admit patient/i })).toBeVisible();
  });
});
