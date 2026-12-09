import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PaymentMethod } from "@/lib/admin";

/** Methods a merchant can declare: plans are paid by mobile money. */
export const mobileMethods: PaymentMethod[] = ["orange_money", "mtn_momo", "moov_money", "wave"];
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const proofTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export interface DeclarationInput { planPrice: number; amount: number; method: string; reference: string; proof: { size: number; type: string } | null; hasPending: boolean }

/** Returns a French error message, or null when the declaration can be sent. */
export function declarationError(d: DeclarationInput): string | null {
  if (d.hasPending) return "Un paiement est déjà en attente de vérification.";
  if (!mobileMethods.includes(d.method as PaymentMethod)) return "Choisissez un moyen de paiement mobile.";
  if (!Number.isInteger(d.amount) || d.amount < d.planPrice) return "Le montant doit être au moins égal au prix du forfait.";
  const ref = d.reference.trim();
  if (ref.length < 3 || ref.length > 80) return "Indiquez la référence de la transaction (3 à 80 caractères).";
  if (d.proof && !proofTypes.includes(d.proof.type)) return "La preuve doit être une image (JPG, PNG, WebP) ou un PDF.";
  if (d.proof && d.proof.size > MAX_PROOF_BYTES) return "La preuve ne doit pas dépasser 5 Mo.";
  return null;
}

export const activePlansQuery = queryOptions({
  queryKey: ["billing", "plans"],
  queryFn: async () => {
    const { data, error } = await supabase.from("plans").select("id, name, price_xof, duration_days").eq("is_active", true).order("price_xof");
    if (error) throw new Error("Impossible de charger les forfaits.");
    return data;
  },
});

export const paymentInfoQuery = queryOptions({
  queryKey: ["billing", "info"],
  queryFn: async () => {
    const { data, error } = await supabase.rpc("get_payment_info");
    if (error) throw new Error("Impossible de charger les instructions de paiement.");
    return data[0] ?? null;
  },
});

export const myPaymentsQuery = (shopId: string) => queryOptions({
  queryKey: ["billing", "payments", shopId],
  queryFn: async () => {
    const { data, error } = await supabase.from("payments")
      .select("id, amount_xof, method, reference, status, decision_note, decided_at, created_at, plans(name)")
      .eq("shop_id", shopId).order("created_at", { ascending: false }).limit(50);
    if (error) throw new Error("Impossible de charger vos paiements.");
    return data;
  },
});

export async function declarePayment(p: { shopId: string; planId: string; amount: number; method: PaymentMethod; reference: string; proof: File | null }) {
  let path: string | null = null;
  if (p.proof) {
    const ext = p.proof.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    path = `${p.shopId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("payment-proofs").upload(path, p.proof);
    if (error) throw new Error("Envoi de la preuve impossible. Réessayez.");
  }
  const { error } = await supabase.from("payments").insert({ shop_id: p.shopId, plan_id: p.planId, amount_xof: p.amount, method: p.method, reference: p.reference.trim(), proof_path: path });
  if (error) throw new Error(error.code === "23505" ? "Un paiement est déjà en attente de vérification." : "Déclaration impossible. Réessayez.");
}
