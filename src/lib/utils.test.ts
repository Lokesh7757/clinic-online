import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins present class names", () => {
    expect(cn("panel", false && "hidden", "rounded")).toBe("panel rounded");
  });

  it("lets later Tailwind utilities override earlier ones", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
});
