import { supabase } from "@/integrations/supabase/client";
import { pendingOfflineOperations, removeOfflineOperation } from "@/lib/offline";
import type { SaleOperation } from "@/lib/sales";
import type { StockOperation } from "@/lib/inventory";

export async function syncOfflineOperations(userId: string) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { synced: 0, pending: 0, error: null };
  const operations = await pendingOfflineOperations(userId);
  let synced = 0;
  for (const entry of operations) {
    let error: { message: string } | null = null;
    if (entry.kind === "sale") {
      const op = entry.payload as SaleOperation;
      const result = await supabase.rpc("record_sale", {
        p_sale_id: op.saleId,
        p_items: op.lines.map((line) => ({ product_id: line.productId, quantity: line.quantity })),
        p_payment_method: op.paymentMethod,
        ...(op.amountReceived !== null ? { p_amount_received: op.amountReceived } : {}),
        p_sold_at: op.soldAt,
      });
      error = result.error;
    } else {
      const op = entry.payload as StockOperation;
      const result = await supabase.rpc("record_stock_movement", {
        p_client_op_id: op.clientOpId,
        p_product_id: op.productId,
        p_kind: op.kind,
        p_quantity: op.quantity,
        ...(op.reason ? { p_reason: op.reason } : {}),
        p_occurred_at: op.occurredAt,
      });
      error = result.error;
    }
    if (error) {
      return {
        synced,
        pending: operations.length - synced,
        error: entry.kind === "sale"
          ? "Une vente hors ligne n’a pas pu être synchronisée. Vérifiez le stock et les produits de la boutique."
          : "Un mouvement de stock hors ligne n’a pas pu être synchronisé. Vérifiez le produit et le stock.",
      };
    }
    await removeOfflineOperation(entry.id);
    synced += 1;
  }
  return { synced, pending: 0, error: null };
}
