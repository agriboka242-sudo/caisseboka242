import { describe, expect, it } from "vitest";
import { summarizeSales, type ReportSale } from "@/lib/reports";

const now = new Date("2026-12-21T12:00:00Z");
const sales: ReportSale[] = [
  {
    sold_at: "2026-12-20T09:00:00Z",
    total_xof: 3000,
    payment_method: "especes",
    sale_items: [
      { product_name: "Riz", quantity: 2, line_total_xof: 2000 },
      { product_name: "Huile", quantity: 1, line_total_xof: 1000 },
    ],
  },
  {
    sold_at: "2026-11-15T10:00:00Z",
    total_xof: 2000,
    payment_method: "mobile_money",
    sale_items: [{ product_name: "Riz", quantity: 2, line_total_xof: 2000 }],
  },
];

describe("summarizeSales", () => {
  it("calculates revenue, average sale, payment methods, and top products", () => {
    const report = summarizeSales(sales, 365, now);
    expect(report.total).toBe(5000);
    expect(report.count).toBe(2);
    expect(report.average).toBe(2500);
    expect(report.methods).toEqual([
      { method: "especes", label: "Espèces", count: 1, total: 3000 },
      { method: "mobile_money", label: "Mobile money", count: 1, total: 2000 },
    ]);
    expect(report.products[0]).toEqual({ name: "Riz", quantity: 4, total: 4000 });
    expect(report.buckets.filter((bucket) => bucket.amount > 0)).toEqual([
      { key: "2026-11", amount: 2000 },
      { key: "2026-12", amount: 3000 },
    ]);
  });

  it("groups short periods by day and ignores sales outside the selected period", () => {
    const report = summarizeSales(sales, 7, now);
    expect(report.bucketByDay).toBe(true);
    expect(report.count).toBe(1);
    expect(report.total).toBe(3000);
    expect(report.buckets.filter((bucket) => bucket.amount > 0)).toEqual([
      { key: "2026-12-20", amount: 3000 },
    ]);
  });
});
