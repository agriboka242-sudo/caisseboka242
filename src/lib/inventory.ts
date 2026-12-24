import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { enqueueOfflineOperation } from "@/lib/offline";

export type Product = Database["public"]["Tables"]["products"]["Row"];
export type Category = Database["public"]["Tables"]["categories"]["Row"];
export type Movement = Database["public"]["Tables"]["stock_movements"]["Row"];
export type MovementKind = Database["public"]["Enums"]["stock_movement_kind"];

export const UNITS: { value: string; label: string }[] = [
  { value: "piece", label: "Pièce" }, { value: "kg", label: "Kilogramme" }, { value: "g", label: "Gramme" },
  { value: "l", label: "Litre" }, { value: "ml", label: "Millilitre" }, { value: "m", label: "Mètre" },
  { value: "carton", label: "Carton" }, { value: "paquet", label: "Paquet" }, { value: "sachet", label: "Sachet" }, { value: "boite", label: "Boîte" },
];
export const unitLabel = (u: string) => UNITS.find((x) => x.value === u)?.label ?? u;

export const KIND_LABELS: Record<MovementKind, string> = {
  initial: "Stock initial", entry: "Entrée", exit: "Sortie", adjustment: "Ajustement", inventory: "Inventaire", sale: "Vente",
};

export type StockLevel = "out" | "low" | "ok";
/** Rupture at or below zero; low stock at or below the alert threshold. */
export function stockLevel(p: Pick<Product, "quantity" | "alert_threshold">): StockLevel {
  const q = Number(p.quantity), t = Number(p.alert_threshold);
  if (q <= 0) return "out";
  if (t > 0 && q <= t) return "low";
  return "ok";
}

/** Mirrors record_stock_movement: the quantity after a movement, or null when refused. */
export function previewMovement(kind: Exclude<MovementKind, "initial">, current: number, qty: number): number | null {
  if (!Number.isFinite(qty)) return null;
  if ((kind === "entry" || kind === "exit" || kind === "sale") && qty <= 0) return null;
  if (kind === "inventory" && qty < 0) return null;
  if (kind === "adjustment" && qty === 0) return null;
  const after = kind === "entry" ? current + qty : kind === "exit" || kind === "sale" ? current - qty : kind === "adjustment" ? current + qty : qty;
  if ((kind === "exit" || kind === "adjustment") && after < 0) return null;
  return Math.round(after * 1000) / 1000;
}

export const formatQty = (n: number | string) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(Number(n));

/**
 * A stock operation carries its own id, generated where it happens (online or, later, offline).
 * The server applies a given id once, so replaying a queued operation never counts it twice.
 */
export interface StockOperation { clientOpId: string; productId: string; kind: Exclude<MovementKind, "initial">; quantity: number; reason?: string | undefined; occurredAt: string }
export function newStockOperation(input: Omit<StockOperation, "clientOpId" | "occurredAt">): StockOperation {
  return { ...input, clientOpId: crypto.randomUUID(), occurredAt: new Date().toISOString() };
}
export async function applyStockOperation(op: StockOperation) {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw new Error("Session indisponible. Reconnectez-vous pour enregistrer ce mouvement.");
  const queue = async () => {
    await enqueueOfflineOperation(userId, "stock", op.clientOpId, op);
    return { movement_id: op.clientOpId, quantity_after: 0, duplicate: false, queued: true };
  };
  if (typeof navigator !== "undefined" && !navigator.onLine) return queue();

  const request = supabase.rpc("record_stock_movement", {
    p_client_op_id: op.clientOpId, p_product_id: op.productId, p_kind: op.kind, p_quantity: op.quantity,
    ...(op.reason ? { p_reason: op.reason } : {}), p_occurred_at: op.occurredAt,
  });
  const result = await Promise.resolve(request).catch((error: unknown) => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return null;
    throw error;
  });
  if (!result) return queue();
  const { data, error } = result;
  if (error) {
    if (typeof navigator !== "undefined" && !navigator.onLine) return queue();
    throw new Error(dbMessage(error.message, "Mouvement refusé."));
  }
  return { ...(data as { movement_id: string; quantity_after: number; duplicate: boolean }), queued: false };
}

export function dbMessage(message: string, fallback: string): string {
  const known = ["Stock insuffisant", "La quantité", "Quantité comptée", "Ajustement nul", "Produit introuvable", "archivez-le", "Catégorie invalide", "Motif trop long"];
  if (message.includes("products_shop_sku_uidx")) return "Ce SKU existe déjà dans votre boutique.";
  if (message.includes("products_shop_barcode_uidx")) return "Ce code-barres existe déjà dans votre boutique.";
  if (message.includes("categories_shop_name_uidx")) return "Cette catégorie existe déjà.";
  return known.some((k) => message.includes(k)) ? message : fallback;
}

export const productsQuery = queryOptions({
  queryKey: ["inventory", "products"],
  queryFn: async () => {
    const { data, error } = await supabase.from("products").select("*").order("name").limit(1000);
    if (error) throw new Error("Impossible de charger les produits.");
    return data;
  },
});
export const categoriesQuery = queryOptions({
  queryKey: ["inventory", "categories"],
  queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("*").order("name");
    if (error) throw new Error("Impossible de charger les catégories.");
    return data;
  },
});
export const movementsQuery = queryOptions({
  queryKey: ["inventory", "movements"],
  queryFn: async () => {
    const { data, error } = await supabase.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(300);
    if (error) throw new Error("Impossible de charger l'historique.");
    return data;
  },
});

export async function photoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from("product-photos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}
