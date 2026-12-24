import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { merchantDestination } from "@/lib/onboarding";
import { isOfflineFailure, readOfflineSnapshot, writeOfflineSnapshot } from "@/lib/offline";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type Shop = Database["public"]["Tables"]["shops"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export interface Account {
  userId: string;
  email: string | null;
  phone?: string | null;
  roles: AppRole[];
  profile: Profile | null;
  shop: Shop | null;
}

/** Signed-in account: roles, profile and shop, read under RLS as the user. */
export const accountQueryOptions = () =>
  queryOptions({
    queryKey: ["account"],
    queryFn: async (): Promise<Account | null> => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUser = sessionData.session?.user;
        return sessionUser
          ? await readOfflineSnapshot<Account>(`account:${sessionUser.id}`)
          : null;
      }
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        if (!isOfflineFailure(userError)) return null;
        const { data: sessionData } = await supabase.auth.getSession();
        const sessionUser = sessionData.session?.user;
        return sessionUser
          ? await readOfflineSnapshot<Account>(`account:${sessionUser.id}`)
          : null;
      }
      const user = userData.user;
      const [roles, profile, shop] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", user.id),
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("shops").select("*").eq("owner_id", user.id).maybeSingle(),
      ]);
      const err = roles.error ?? profile.error ?? shop.error;
      if (err) throw new Error("Impossible de charger votre compte. Vérifiez votre connexion.");
      const account: Account = {
        userId: user.id,
        email: user.email ?? null,
        phone: user.phone ?? null,
        roles: (roles.data ?? []).map((r) => r.role),
        profile: profile.data,
        shop: shop.data,
      };
      await writeOfflineSnapshot(`account:${user.id}`, account);
      return account;
    },
  });

export function homePathFor(
  account: Account | null,
): "/admin" | "/app" | "/configuration" | "/auth" | "/acces-refuse" {
  return account?.roles.includes("super_admin") ? "/admin" : merchantDestination(account);
}

/** Whole days left in the trial, never negative. */
export function trialDaysLeft(trialEndsAt: string, now: Date = new Date()): number {
  const ms = new Date(trialEndsAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export function formatXOF(amount: number): string {
  return new Intl.NumberFormat("fr-CI", {
    style: "currency",
    currency: "XOF",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(iso: string, timeZone = "Africa/Abidjan"): string {
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone }).format(new Date(iso));
}

export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou mot de passe incorrect.";
  if (m.includes("invalid phone") || m.includes("phone number"))
    return "Numéro de téléphone ou mot de passe incorrect.";
  if (m.includes("sms")) return "Envoi SMS impossible. Vérifiez la configuration du fournisseur.";
  if (m.includes("email not confirmed")) return "Confirmez d'abord votre e-mail via le lien reçu.";
  if (m.includes("already registered")) return "Un compte existe déjà avec cet e-mail.";
  if (m.includes("password")) return "Mot de passe invalide : 8 caractères minimum.";
  if (m.includes("rate limit")) return "Trop de tentatives. Réessayez dans quelques minutes.";
  return "Une erreur est survenue. Réessayez.";
}
