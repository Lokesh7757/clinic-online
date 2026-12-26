import { describe, expect, it } from "vitest";
import { InMemoryRateLimiter } from "@/lib/security/rate-limit";
import {
  clinicOnboardingSchema,
  indianPhoneSchema,
  indianPincodeSchema,
  patientCreateSchema,
} from "@/lib/validation/phase1";

describe("Phase 1 validation schemas & rate limiter", () => {
  it("validates Indian mobile numbers and pincodes", () => {
    expect(indianPhoneSchema.safeParse("+91 9876543210").success).toBe(true);
    expect(indianPhoneSchema.safeParse("12345").success).toBe(false);
    expect(indianPincodeSchema.safeParse("422001").success).toBe(true);
    expect(indianPincodeSchema.safeParse("012345").success).toBe(false);
  });

  it("rejects mismatched onboarding passwords", () => {
    const res = clinicOnboardingSchema.safeParse({
      clinicName: "Arogya Clinic",
      address: "MG Road, Nashik",
      city: "Nashik",
      state: "Maharashtra",
      pincode: "422001",
      clinicPhone: "9876543210",
      clinicEmail: "info@arogya.in",
      doctorName: "Dr. Rao",
      doctorEmail: "dr@arogya.in",
      doctorPhone: "9876543210",
      password: "StrongPassword!123",
      confirmPassword: "DifferentPassword!123",
    });
    expect(res.success).toBe(false);
  });

  it("rejects future patient date of birth", () => {
    const res = patientCreateSchema.safeParse({
      fullName: "Test Patient",
      gender: "MALE",
      phone: "9876543210",
      dateOfBirth: "2099-01-01",
    });
    expect(res.success).toBe(false);
  });

  it("rate limits excessive login attempts", () => {
    const limiter = new InMemoryRateLimiter(2, 60_000);
    expect(limiter.consume("u@clinic.in", 1000).allowed).toBe(true);
    expect(limiter.consume("u@clinic.in", 2000).allowed).toBe(true);
    expect(limiter.consume("u@clinic.in", 3000).allowed).toBe(false);
    limiter.reset("u@clinic.in");
    expect(limiter.consume("u@clinic.in", 4000).allowed).toBe(true);
  });
});
