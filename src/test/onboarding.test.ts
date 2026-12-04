import { describe, expect, it } from "vitest";
import { merchantDestination, recoveryAllowed, shopSetupSchema } from "@/lib/onboarding";

describe("merchant access", () => {
  it("requires authentication", () => expect(merchantDestination(null)).toBe("/auth"));
  it("requires a merchant role", () => expect(merchantDestination({ roles: [], shop: { id: "s" } })).toBe("/acces-refuse"));
  it("requires shop creation before dashboard access", () => expect(merchantDestination({ roles: ["merchant"], shop: null })).toBe("/configuration"));
  it("opens dashboard only for a merchant with a shop", () => expect(merchantDestination({ roles: ["merchant"], shop: { id: "s" } })).toBe("/app"));
});

describe("shop input security", () => {
  const values = { full_name: "Geoffroy Bob", shop_name: "Boutique Abidjan", phone: "" };
  it("rejects a supplied owner", () => expect(shopSetupSchema.safeParse({ ...values, owner_id: "other-user" }).success).toBe(false));
  it("rejects a supplied role", () => expect(shopSetupSchema.safeParse({ ...values, role: "super_admin" }).success).toBe(false));
  it("rejects a supplied trial end", () => expect(shopSetupSchema.safeParse({ ...values, trial_ends_at: "2099-01-01" }).success).toBe(false));
  it("accepts profile and shop details only", () => expect(shopSetupSchema.parse(values)).toEqual(values));
});

describe("password recovery", () => {
  it("rejects ordinary sessions", () => expect(recoveryAllowed("user-a", null, false)).toBe(false));
  it("rejects another user's recovery marker", () => expect(recoveryAllowed("user-a", "user-b", false)).toBe(false));
  it("requires a validated user", () => expect(recoveryAllowed(null, null, true)).toBe(false));
  it("accepts the validated recovery user", () => expect(recoveryAllowed("user-a", "user-a", false)).toBe(true));
});