import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { recoveryAllowed } from "@/lib/onboarding";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe — CaisseAfricaPOS" },
      { name: "description", content: "Choisissez un nouveau mot de passe CaisseAfricaPOS." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nouveau mot de passe — CaisseAfricaPOS" },
      { property: "og:description", content: "Choisissez un nouveau mot de passe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ready, setReady] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const isRecovery = new URLSearchParams(window.location.hash.slice(1)).get("type") === "recovery";
    let active = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (active) setReady(!error && recoveryAllowed(data.user?.id ?? null, window.sessionStorage.getItem("africapos-recovery-user"), isRecovery));
    }).catch(() => { if (active) setReady(false); });
    return () => { active = false; };
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready) return;
    setError(null);
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("confirmation") ?? "")) return setError("Les mots de passe ne correspondent pas.");
    if (password.length < 8) return setError("8 caractères minimum.");
    setPending(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) return setError("Impossible de modifier le mot de passe. Le lien a peut-être expiré.");
    toast.success("Mot de passe modifié.");
    window.sessionStorage.removeItem("africapos-recovery-user");
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Logo />
        <h1 className="mt-8 text-2xl font-bold">Nouveau mot de passe</h1>
        {ready === false ? (
          <p className="mt-3 text-sm text-muted-foreground">Ce lien est invalide ou a expiré. Demandez un nouveau lien depuis « Mot de passe oublié ».</p>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="password">Nouveau mot de passe</Label><Input id="password" name="password" type="password" autoComplete="new-password" required className="h-11" /></div>
            <div className="grid gap-1.5"><Label htmlFor="confirmation">Confirmer le mot de passe</Label><Input id="confirmation" name="confirmation" type="password" autoComplete="new-password" required minLength={8} className="h-11" /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={pending || ready === null} className="h-11">{pending && <Loader2 className="animate-spin" />}Enregistrer</Button>
          </form>
        )}
      </div>
    </div>
  );
}
