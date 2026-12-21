import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Enums = Database["public"]["Enums"];
export type PaymentMethod = Enums["payment_method"];
export type SubStatus = Enums["subscription_status"];

export const methodLabel: Record<PaymentMethod, string> = {
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
  moov_money: "Moov Money",
  wave: "Wave",
  virement: "Virement bancaire",
  especes: "Espèces",
};
export const statusLabel: Record<string, string> = {
  trialing: "Essai",
  active: "Actif",
  past_due: "Impayé",
  canceled: "Résilié",
  expired: "Expiré",
};
export const paymentStatusLabel: Record<string, string> = {
  pending: "En attente",
  approved: "Approuvé",
  rejected: "Rejeté",
};

export interface BillingShop {
  subscription_status: SubStatus;
  trial_ends_at: string;
  current_period_end: string | null;
}

/** Status as of `now`: an ended trial or paid period counts as expired. */
export function effectiveStatus(s: BillingShop, now: Date = new Date()): SubStatus {
  const t = now.getTime();
  if (s.subscription_status === "trialing" && new Date(s.trial_ends_at).getTime() <= t)
    return "expired";
  if (
    s.subscription_status === "active" &&
    s.current_period_end &&
    new Date(s.current_period_end).getTime() <= t
  )
    return "expired";
  return s.subscription_status;
}

export function hasBillingAccess(s: BillingShop, now: Date = new Date()): boolean {
  const status = effectiveStatus(s, now);
  return status === "trialing" || status === "active";
}

/** Last `n` months (oldest first) as keys "YYYY-MM" in Africa/Abidjan (UTC). */
export function lastMonths(n: number, now: Date = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

export function countByMonth(dates: string[], months: string[]): number[] {
  return months.map((m) => dates.filter((d) => d.slice(0, 7) === m).length);
}

export function monthLabel(key: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${key}-01T00:00:00Z`));
}

export const adminShopsQuery = queryOptions({
  queryKey: ["admin", "shops"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("shops")
      .select(
        "id, name, owner_id, country_code, subscription_status, trial_ends_at, current_period_end, created_at, plans(name)",
      )
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error("Impossible de charger les boutiques.");
    return data;
  },
});

export const adminPaymentsQuery = queryOptions({
  queryKey: ["admin", "payments"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("payments")
      .select(
        "id, shop_id, amount_xof, method, reference, proof_path, status, received_at, received_by, decided_by, decided_at, decision_note, created_at, shops(name), plans(name, price_xof)",
      )
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error("Impossible de charger les paiements.");
    return data;
  },
});

export const adminPlansQuery = queryOptions({
  queryKey: ["admin", "plans"],
  queryFn: async () => {
    const { data, error } = await supabase.from("plans").select("*").order("price_xof");
    if (error) throw new Error("Impossible de charger les forfaits.");
    return data;
  },
});

export const adminProfilesQuery = queryOptions({
  queryKey: ["admin", "profiles"],
  queryFn: async () => {
    const [profiles, roles] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, phone, created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    if (profiles.error || roles.error) throw new Error("Impossible de charger les commerçants.");
    return profiles.data.map((p) => ({
      ...p,
      roles: roles.data.filter((r) => r.user_id === p.id).map((r) => r.role),
    }));
  },
});

export async function openProof(path: string) {
  const { data, error } = await supabase.storage.from("payment-proofs").createSignedUrl(path, 120);
  if (error || !data) throw new Error("Preuve introuvable.");
  window.open(data.signedUrl, "_blank", "noopener");
}
