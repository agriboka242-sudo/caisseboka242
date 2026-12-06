import { Badge } from "@/components/ui/badge";
import { stockLevel, type Product } from "@/lib/inventory";

export function StockBadge({ product }: { product: Pick<Product, "quantity" | "alert_threshold"> }) {
  const level = stockLevel(product);
  if (level === "out") return <Badge variant="destructive">Rupture</Badge>;
  if (level === "low") return <Badge variant="outline" className="border-chart-4 bg-chart-4/15 text-foreground">Stock faible</Badge>;
  return <Badge variant="secondary">En stock</Badge>;
}
