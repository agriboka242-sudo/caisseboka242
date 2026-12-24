import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { Product } from "@/lib/inventory";
import { enqueueOfflineOperation, isOfflineFailure } from "@/lib/offline";

export type Sale = Database["public"]["Tables"]["sales"]["Row"];
export type SaleItem = Database["public"]["Tables"]["sale_items"]["Row"];
export type SaleWithItems = Sale & { sale_items: SaleItem[] };
export type PaymentMethod = "especes" | "mobile_money";
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  especes: "Espèces",
  mobile_money: "Mobile money",
};

export interface CartLine {
  productId: string;
  quantity: number;
}

/** Line total in whole XOF, rounded like the database does. */
export const lineTotal = (quantity: number, unitPrice: number) => Math.round(quantity * unitPrice);

export function cartTotal(
  lines: CartLine[],
  products: Pick<Product, "id" | "sale_price_xof">[],
): number {
  return lines.reduce(
    (sum, l) =>
      sum + lineTotal(l.quantity, products.find((p) => p.id === l.productId)?.sale_price_xof ?? 0),
    0,
  );
}

/** Change to give back for a cash payment, or null when the amount received does not cover the total. */
export function changeDue(total: number, received: number): number | null {
  return Number.isInteger(received) && received >= total ? received - total : null;
}

/** First line that asks for more than the stock on hand, if any. */
export function overStockLine(
  lines: CartLine[],
  products: Pick<Product, "id" | "quantity">[],
): CartLine | null {
  return (
    lines.find(
      (l) => l.quantity > Number(products.find((p) => p.id === l.productId)?.quantity ?? 0),
    ) ?? null
  );
}

/**
 * A sale keeps the same id when it is replayed after an offline period.
 * The server records a given id once, so replaying a queued sale never deducts stock twice.
 */
export interface SaleOperation {
  saleId: string;
  lines: CartLine[];
  unitPrices: Record<string, number>;
  paymentMethod: PaymentMethod;
  amountReceived: number | null;
  soldAt: string;
}
export function newSaleOperation(input: Omit<SaleOperation, "saleId" | "soldAt">): SaleOperation {
  return { ...input, saleId: crypto.randomUUID(), soldAt: new Date().toISOString() };
}

function saleMessage(message: string): string {
  const known = [
    "Stock insuffisant",
    "Montant reçu",
    "Panier vide",
    "Quantité invalide",
    "Produit introuvable",
    "Produit archivé",
    "Montant de la vente",
  ];
  return known.some((k) => message.includes(k)) ? message : "Vente refusée. Réessayez.";
}

export async function applySaleOperation(op: SaleOperation, userId: string) {
  const queue = async () => {
    await enqueueOfflineOperation(userId, "sale", op.saleId, op);
    return { sale_id: op.saleId, total_xof: 0, duplicate: false, queued: true };
  };
  if (typeof navigator !== "undefined" && !navigator.onLine) return queue();

  const request = supabase.rpc("record_sale", {
    p_sale_id: op.saleId,
    p_items: op.lines.map((l) => ({ product_id: l.productId, quantity: l.quantity })),
    p_payment_method: op.paymentMethod,
    ...(op.amountReceived !== null ? { p_amount_received: op.amountReceived } : {}),
    p_sold_at: op.soldAt,
  });
  const result = await Promise.resolve(request).catch((error: unknown) => {
    if (isOfflineFailure(error)) return null;
    throw error;
  });
  if (!result) return queue();
  const { data, error } = result;
  if (error) {
    if (isOfflineFailure(error)) return queue();
    throw new Error(saleMessage(error.message));
  }
  return { ...(data as { sale_id: string; total_xof: number; duplicate: boolean }), queued: false };
}

export async function deleteSale(saleId: string) {
  const { data, error } = await supabase.rpc("delete_sale", { p_sale_id: saleId });
  if (error) {
    const message = error.message.includes("introuvable")
      ? "Cette vente a déjà été supprimée."
      : error.message.includes("boutique")
        ? "Accès à cette vente refusé."
        : "Suppression impossible. Réessayez.";
    throw new Error(message);
  }
  return data as { sale_id: string; deleted: boolean };
}

export const salesQuery = queryOptions({
  queryKey: ["sales", "list"],
  queryFn: async ({ client }) => {
    const cached = () => client.getQueryData<SaleWithItems[]>(["sales", "list"]) ?? [];
    if (typeof navigator !== "undefined" && !navigator.onLine) return cached();
    const { data, error } = await supabase
      .from("sales")
      .select("*, sale_items(*)")
      .order("sold_at", { ascending: false })
      .limit(200);
    if (error) {
      if (isOfflineFailure(error)) return cached();
      throw new Error("Impossible de charger les ventes.");
    }
    return data;
  },
});
