import { describe, expect, it } from "vitest";
import { homePathFor, trialDaysLeft } from "@/lib/account";

describe("trialDaysLeft", () => {
  it("counts 14 days for a trial that just started", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(trialDaysLeft("2026-01-15T00:00:00Z", now)).toBe(14);
  });
  it("never goes below zero after the trial ends", () => {
    expect(trialDaysLeft("2026-01-01T00:00:00Z", new Date("2026-02-01T00:00:00Z"))).toBe(0);
  });
});

describe("homePathFor", () => {
  const base = { userId: "u", email: null, profile: null, shop: null };
  it("sends super admins to /admin", () => {
    expect(homePathFor({ ...base, roles: ["super_admin"] })).toBe("/admin");
  });
  it("sends merchants without a shop to configuration", () => {
    expect(homePathFor({ ...base, roles: ["merchant"] })).toBe("/configuration");
  });
});
