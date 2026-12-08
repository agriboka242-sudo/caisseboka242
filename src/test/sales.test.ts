import { describe, expect, it } from "vitest";
import { cartTotal, changeDue, overStockLine } from "@/lib/sales";

const products = [{ id: "a", sale_price_xof: 500, quantity: 10 }, { id: "b", sale_price_xof: 1250, quantity: 2 }];
describe("cartTotal", () => {
  it("sums quantity times sale price in XOF", () => expect(cartTotal([{ productId: "a", quantity: 3 }, { productId: "b", quantity: 2 }], products)).toBe(4000));
  it("rounds fractional quantities to whole XOF", () => expect(cartTotal([{ productId: "b", quantity: 0.333 }], products)).toBe(416));
});
describe("changeDue", () => {
  it("returns the change for cash", () => expect(changeDue(4000, 5000)).toBe(1000));
  it("refuses an amount below the total", () => expect(changeDue(4000, 3500)).toBeNull());
});
describe("overStockLine", () => {
  it("flags a line above the stock on hand", () => expect(overStockLine([{ productId: "b", quantity: 3 }], products)?.productId).toBe("b"));
  it("accepts a cart within stock", () => expect(overStockLine([{ productId: "a", quantity: 10 }], products)).toBeNull());
});
