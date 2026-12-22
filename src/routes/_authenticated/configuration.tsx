import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Check, ChevronLeft, ChevronRight, Loader2, LogOut, Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { accountQueryOptions, homePathFor } from "@/lib/account";
import { shopSetupSchema } from "@/lib/onboarding";
import { privatePageHead } from "@/lib/page-head";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";

export const Route = createFileRoute("/_authenticated/configuration")({
  beforeLoad: async ({ context }) => {
    const account = await context.queryClient.ensureQueryData(accountQueryOptions());
    if (!account) throw redirect({ to: "/auth" });
    if (account.shop || account.roles.includes("super_admin"))
      throw redirect({ to: homePathFor(account) });
    if (!account.roles.includes("merchant")) throw redirect({ to: "/acces-refuse" });
  },
  head: () =>
    privatePageHead(
      "Créer votre boutique — CaisseAfricaPOS",
      "Configurez votre boutique et démarrez votre essai gratuit de 14 jours.",
    ),
  component: SetupShop,
});

function SetupShop() {
  const { data: account } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [values, setValues] = useState({
    full_name: account?.profile?.full_name ?? "",
    phone: account?.profile?.phone ?? "",
    shop_name: "",
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (step === 1) {
      setStep(2);
      return;
    }
    const parsed = shopSetupSchema.safeParse(values);
    if (!parsed.success) {
      setError("Vérifiez le nom de la boutique et votre nom (2 à 100 caractères).");
      return;
    }
    setPending(true);
    try {
      const { error: rpcError } = await supabase.rpc("create_my_shop", {
        shop_name: parsed.data.shop_name,
        full_name: parsed.data.full_name,
        phone: parsed.data.phone,
      });
      if (rpcError) {
        if (rpcError.code === "23505" || rpcError.message.includes("déjà une boutique")) {
          throw new Error(
            "Votre compte possède déjà une boutique. Revenez à votre tableau de bord.",
          );
        }
        throw new Error("Impossible de créer votre boutique. Réessayez.");
      }
      await qc.invalidateQueries({ queryKey: ["account"] });
      await navigate({ to: "/app", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible. Réessayez.");
    } finally {
      setPending(false);
    }
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      setError("Déconnexion impossible. Réessayez.");
      return;
    }
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-5 md:px-8">
        <Logo />
        <Button variant="ghost" onClick={signOut} disabled={pending}>
          <LogOut className="size-4" />
          <span className="hidden sm:inline">Déconnexion</span>
        </Button>
      </header>
      <main className="mx-auto max-w-lg px-5 py-10 md:py-16">
        <div className="mb-8 flex items-center gap-3 text-sm">
          <span className={step === 1 ? "font-semibold text-foreground" : "text-success"}>
            1. Votre profil
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
          <span className={step === 2 ? "font-semibold text-foreground" : "text-muted-foreground"}>
            2. Votre boutique
          </span>
        </div>
        <Store className="mb-4 size-9 text-success" />
        <h1 className="text-2xl font-bold">
          {step === 1 ? "Bienvenue sur CaisseAfricaPOS" : "Créons votre boutique"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {step === 1
            ? (account?.email ?? account?.phone)
            : "Votre essai gratuit de 14 jours commence à la création."}
        </p>
        <form onSubmit={submit} className="mt-8 grid gap-5">
          {step === 1 ? (
            <>
              <div className="grid gap-2">
                <Label htmlFor="full_name">Nom complet</Label>
                <Input
                  id="full_name"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={values.full_name}
                  onChange={(e) => setValues({ ...values, full_name: e.target.value })}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="phone">Téléphone (facultatif)</Label>
                <Input
                  id="phone"
                  type="tel"
                  maxLength={30}
                  autoComplete="tel"
                  value={values.phone}
                  onChange={(e) => setValues({ ...values, phone: e.target.value })}
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="shop_name">Nom de la boutique</Label>
                <Input
                  id="shop_name"
                  required
                  minLength={2}
                  maxLength={100}
                  autoFocus
                  value={values.shop_name}
                  onChange={(e) => setValues({ ...values, shop_name: e.target.value })}
                />
              </div>
              <dl className="grid gap-3 border-y py-5 text-sm">
                {[
                  ["Pays", "Côte d'Ivoire"],
                  ["Devise", "XOF"],
                  ["Fuseau horaire", "Africa/Abidjan"],
                  ["Abonnement", "Essai gratuit — 14 jours"],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-2">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-3">
            {step === 2 && (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => setStep(1)}
                aria-label="Revenir au profil"
              >
                <ChevronLeft />
              </Button>
            )}
            <Button type="submit" disabled={pending} className="min-h-11 flex-1">
              {pending ? (
                <Loader2 className="animate-spin" />
              ) : step === 1 ? (
                <ChevronRight />
              ) : (
                <Check />
              )}
              {step === 1 ? "Continuer" : "Créer ma boutique"}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
