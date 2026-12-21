import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PAYMENT_LABELS, type PaymentMethod } from "@/lib/sales";

export const reportPeriods = [
  { days: 7, label: "7 derniers jours" },
  { days: 30, label: "30 derniers jours" },
  { days: 90, label: "90 derniers jours" },
  { days: 365, label: "12 derniers mois" },
] as const;

export type ReportPeriod = (typeof reportPeriods)[number]["days"];

export interface ReportSale {
  sold_at: string;
  total_xof: number;
  payment_method: PaymentMethod;
  sale_items: {
    product_name: string;
    quantity: number;
    line_total_xof: number;
  }[];
}

export function reportQuery(days: ReportPeriod, now: Date = new Date()) {
  const start = new Date(now.getTime() - days * 86_400_000).toISOString();
  return queryOptions({
    queryKey: ["reports", "sales", days],
    queryFn: async () => {
      const all: ReportSale[] = [];
      const pageSize = 1000;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase
          .from("sales")
          .select(
            "sold_at, total_xof, payment_method, sale_items(product_name, quantity, line_total_xof)",
          )
          .gte("sold_at", start)
          .order("sold_at", { ascending: false })
          .order("id", { ascending: true })
          .range(offset, offset + pageSize - 1);
        if (error) throw new Error("Impossible de charger les rapports de ventes.");
        all.push(...data);
        if (data.length < pageSize) return all;
      }
    },
  });
}

export function summarizeSales(sales: ReportSale[], days: ReportPeriod, now: Date = new Date()) {
  const bucketByDay = days <= 30;
  const start = new Date(now.getTime() - days * 86_400_000);
  const includedSales = sales.filter((sale) => {
    const time = new Date(sale.sold_at).getTime();
    return time >= start.getTime() && time <= now.getTime();
  });
  const buckets = new Map<string, number>();
  const methodTotals = new Map<PaymentMethod, { count: number; total: number }>();
  const productTotals = new Map<string, { quantity: number; total: number }>();

  if (bucketByDay) {
    for (let offset = 0; offset < days; offset += 1) {
      const date = new Date(start.getTime() + offset * 86_400_000);
      buckets.set(date.toISOString().slice(0, 10), 0);
    }
  } else {
    const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    while (cursor <= lastMonth) {
      buckets.set(cursor.toISOString().slice(0, 7), 0);
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  let total = 0;
  for (const sale of includedSales) {
    total += sale.total_xof;
    const saleDate = sale.sold_at.slice(0, 10);
    const bucket = bucketByDay ? saleDate : saleDate.slice(0, 7);
    if (buckets.has(bucket)) buckets.set(bucket, (buckets.get(bucket) ?? 0) + sale.total_xof);

    const method = methodTotals.get(sale.payment_method) ?? { count: 0, total: 0 };
    method.count += 1;
    method.total += sale.total_xof;
    methodTotals.set(sale.payment_method, method);

    for (const item of sale.sale_items) {
      const product = productTotals.get(item.product_name) ?? { quantity: 0, total: 0 };
      product.quantity += Number(item.quantity);
      product.total += item.line_total_xof;
      productTotals.set(item.product_name, product);
    }
  }

  return {
    total,
    count: includedSales.length,
    average: includedSales.length ? Math.round(total / includedSales.length) : 0,
    bucketByDay,
    buckets: [...buckets].map(([key, amount]) => ({ key, amount })),
    methods: [...methodTotals].map(([method, value]) => ({
      method,
      label: PAYMENT_LABELS[method],
      ...value,
    })),
    products: [...productTotals]
      .map(([name, value]) => ({ name, ...value }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5),
  };
}

export function reportBucketLabel(key: string, bucketByDay: boolean): string {
  const date = new Date(`${key}${bucketByDay ? "T12:00:00" : "-01T12:00:00"}Z`);
  return new Intl.DateTimeFormat("fr-FR", {
    ...(bucketByDay ? { day: "2-digit", month: "short" } : { month: "short", year: "2-digit" }),
    timeZone: "Africa/Abidjan",
  }).format(date);
}
