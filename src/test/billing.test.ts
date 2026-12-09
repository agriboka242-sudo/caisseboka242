import { describe, expect, it } from "vitest";
import { declarationError, mobileMethods } from "@/lib/billing";

const ok = { planPrice: 5000, amount: 5000, method: "wave", reference: "TX-12345", proof: null, hasPending: false };
describe("declarationError", () => {
  it("accepts a mobile money payment at the plan price", () => expect(declarationError(ok)).toBeNull());
  it("only offers mobile money methods", () => {
    expect(mobileMethods).toEqual(["orange_money", "mtn_momo", "moov_money", "wave"]);
    expect(declarationError({ ...ok, method: "especes" })).not.toBeNull();
  });
  it("refuses an amount below the plan price", () => expect(declarationError({ ...ok, amount: 4999 })).not.toBeNull());
  it("refuses a second payment while one is pending", () => expect(declarationError({ ...ok, hasPending: true })).not.toBeNull());
  it("requires a transaction reference", () => expect(declarationError({ ...ok, reference: " a " })).not.toBeNull());
  it("refuses a proof over 5 MB", () => expect(declarationError({ ...ok, proof: { size: 6 * 1024 * 1024, type: "image/png" } })).not.toBeNull());
});
