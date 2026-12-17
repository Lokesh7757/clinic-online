import { describe, expect, it } from "vitest";
import { assertPaise, calculateLineTotalPaise } from "@/lib/money";

describe("money in integer paise", () => {
  it("calculates line totals without floating point currency", () => {
    expect(calculateLineTotalPaise(3, 125)).toBe(375);
  });

  it("rejects fractional or unsafe paise values", () => {
    expect(() => assertPaise(10.5)).toThrow(RangeError);
    expect(() => assertPaise(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
