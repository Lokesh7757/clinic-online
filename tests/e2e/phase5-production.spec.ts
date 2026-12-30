import { expect, test } from "@playwright/test";

test.describe("Phase 5 Production Readiness Routes", () => {
  test("unauthenticated visitors are redirected from admin system settings pages", async ({ page }) => {
    for (const route of [
      "/settings/system",
      "/settings/backups",
      "/settings/diagnostics",
      "/settings/updates",
      "/license",
    ]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("public health endpoints never leak credentials or raw paths", async ({ request }) => {
    const res = await request.get("/api/health/licensing");
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.details.patientDataShared).toBe(false);
    const text = JSON.stringify(body);
    expect(text).not.toMatch(/AUTH_SECRET|SQLSERVER_PASSWORD|PRIVATE KEY/i);
  });

  test("admin system API routes reject unauthenticated access", async ({ request }) => {
    for (const endpoint of [
      "/api/system/status",
      "/api/system/backups",
      "/api/system/diagnostics",
      "/api/system/licensing",
      "/api/system/updates",
    ]) {
      const res = await request.get(endpoint);
      expect(res.status()).toBe(401);
    }
  });
});

test.describe("Phase 5 Live SQL Server Production Checks (Gated)", () => {
  test.skip(process.env.RUN_LIVE_E2E !== "1", "Set RUN_LIVE_E2E=1 with SQL Server Express running.");

  test("database health endpoint reports connected", async ({ request }) => {
    const res = await request.get("/api/health/database");
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.details.connected).toBe(true);
  });
});
