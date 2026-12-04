import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nouveau mot de passe — AFRICAPOS" },
      { name: "description", content: "Choisissez un nouveau mot de passe AFRICAPOS." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nouveau mot de passe — AFRICAPOS" },
      { property: "og:description", content: "Choisissez un nouveau mot de passe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery");
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady(true);
    });
    supabase.auth.getSession().then(({ data: s }) => setReady(isRecovery || !!s.session));
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    if (password.length < 8) return setError("8 caractères minimum.");
    setPending(true);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) return setError("Impossible de modifier le mot de passe. Le lien a peut-être expiré.");
    toast.success("Mot de passe modifié.");
    navigate({ to: "/app", replace: true });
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
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={pending || ready === null} className="h-11">{pending && <Loader2 className="animate-spin" />}Enregistrer</Button>
          </form>
        )}
      </div>
    </div>
  );
}
