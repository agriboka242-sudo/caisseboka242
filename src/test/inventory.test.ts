import { describe, expect, it } from "vitest";
import { previewMovement, stockLevel } from "@/lib/inventory";

describe("stockLevel", () => {
  it("flags zero or less as rupture", () => expect(stockLevel({ quantity: 0, alert_threshold: 5 })).toBe("out"));
  it("flags at or below threshold as low", () => expect(stockLevel({ quantity: 5, alert_threshold: 5 })).toBe("low"));
  it("is ok above threshold", () => expect(stockLevel({ quantity: 6, alert_threshold: 5 })).toBe("ok"));
});
describe("previewMovement", () => {
  it("adds entries and removes exits", () => {
    expect(previewMovement("entry", 10, 4)).toBe(14);
    expect(previewMovement("exit", 10, 4)).toBe(6);
  });
  it("refuses an exit beyond stock", () => expect(previewMovement("exit", 3, 4)).toBeNull());
  it("sets the counted quantity on inventory", () => expect(previewMovement("inventory", 10, 7)).toBe(7));
  it("allows signed adjustments without going negative", () => {
    expect(previewMovement("adjustment", 10, -3)).toBe(7);
    expect(previewMovement("adjustment", 2, -3)).toBeNull();
  });
});
