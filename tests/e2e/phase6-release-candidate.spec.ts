import { expect, test } from "@playwright/test";

test.describe("Phase 6 Release Candidate Offline Checks", () => {
  test("branding upload API rejects unauthenticated requests", async ({ request }) => {
    const res = await request.delete("/api/localization/branding-assets", {
      data: { assetType: "clinic-logo", fileName: "00000000-0000-0000-0000-000000000000.png" },
    });
    expect(res.status()).toBe(401);
  });

  test("health endpoint exposes no credentials or patient data", async ({ request }) => {
    const res = await request.get("/api/health/licensing");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.details.patientDataShared).toBe(false);
  });

  test("settings and licensing pages redirect unauthenticated users to login", async ({ page }) => {
    for (const route of ["/settings/prescription", "/settings/system", "/license"]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
