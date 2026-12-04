import { describe, expect, it } from "vitest";
import { countByMonth, effectiveStatus, lastMonths } from "@/lib/admin";

const now = new Date("2026-12-04T12:00:00Z");
describe("effectiveStatus", () => {
  it("counts an ended trial as expired", () => {
    expect(effectiveStatus({ subscription_status: "trialing", trial_ends_at: "2026-12-01T00:00:00Z", current_period_end: null }, now)).toBe("expired");
  });
  it("keeps a running trial", () => {
    expect(effectiveStatus({ subscription_status: "trialing", trial_ends_at: "2026-12-10T00:00:00Z", current_period_end: null }, now)).toBe("trialing");
  });
  it("counts an ended paid period as expired", () => {
    expect(effectiveStatus({ subscription_status: "active", trial_ends_at: "2026-01-01T00:00:00Z", current_period_end: "2026-12-03T00:00:00Z" }, now)).toBe("expired");
  });
});
describe("months", () => {
  it("lists the last months oldest first and counts per month", () => {
    const m = lastMonths(3, now);
    expect(m).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(countByMonth(["2026-12-01T00:00:00Z", "2026-11-05T00:00:00Z", "2026-12-02T00:00:00Z"], m)).toEqual([0, 1, 2]);
  });
});
