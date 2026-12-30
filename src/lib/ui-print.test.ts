import { describe, expect, it } from "vitest";
import {
  A4_PAGE_STANDARD,
  getPrintLangClass,
  SUPPORTED_PRINT_LANGUAGES,
} from "@/components/print/print-document";
import { canViewNavItem, resolvePermissionsForRoles } from "@/lib/rbac";

describe("CLINIC-105 UI & A4 print standardization", () => {
  it("defines exact A4 page dimensions and margins", () => {
    expect(A4_PAGE_STANDARD.widthMm).toBe(210);
    expect(A4_PAGE_STANDARD.heightMm).toBe(297);
    expect(A4_PAGE_STANDARD.portraitMargin).toBe("12mm 14mm");
    expect(A4_PAGE_STANDARD.landscapeMargin).toBe("10mm 12mm");
  });

  it("supports English, Hindi, Marathi, and Kannada print fonts", () => {
    expect(SUPPORTED_PRINT_LANGUAGES).toEqual(["en", "hi", "mr", "kn"]);
    expect(getPrintLangClass("en")).toBe("");
    expect(getPrintLangClass("hi")).toBe("lang-hi");
    expect(getPrintLangClass("mr")).toBe("lang-mr");
    expect(getPrintLangClass("kn")).toBe("lang-kn");
  });

  it("keeps permission-aware navigation intact for responsive DashboardShell", () => {
    const receptionist = {
      active: true,
      roles: ["RECEPTIONIST" as const],
      permissions: resolvePermissionsForRoles(["RECEPTIONIST"]),
    };
    expect(canViewNavItem(receptionist, "/patients")).toBe(true);
    expect(canViewNavItem(receptionist, "/opd")).toBe(true);
    expect(canViewNavItem(receptionist, "/billing")).toBe(true);
    expect(canViewNavItem(receptionist, "/settings")).toBe(false);
    expect(canViewNavItem(receptionist, "/inventory")).toBe(false);
  });
});
