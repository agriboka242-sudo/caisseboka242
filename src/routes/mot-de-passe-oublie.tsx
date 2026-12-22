import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/app/Logo";

export const Route = createFileRoute("/mot-de-passe-oublie")({
  head: () => ({
    meta: [
      { title: "Mot de passe oublié — CaisseAfricaPOS" },
      { name: "description", content: "Recevez un lien pour réinitialiser votre mot de passe CaisseAfricaPOS." },
      { property: "og:title", content: "Mot de passe oublié — CaisseAfricaPOS" },
      { property: "og:description", content: "Réinitialisez votre mot de passe." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Forgot,
});

function Forgot() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email") ?? "").trim();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password`,
    });
    setPending(false);
    if (error) setError("Envoi impossible. Réessayez dans quelques minutes.");
    else setSent(true);
  }
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Logo />
        <h1 className="mt-8 text-2xl font-bold">Mot de passe oublié</h1>
        {sent ? (
          <p className="mt-3 text-sm text-muted-foreground">Si un compte existe pour cet e-mail, un lien de réinitialisation vient d'être envoyé.</p>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 grid gap-4">
            <div className="grid gap-1.5"><Label htmlFor="email">E-mail</Label><Input id="email" name="email" type="email" required className="h-11" /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={pending} className="h-11">{pending && <Loader2 className="animate-spin" />}Envoyer le lien</Button>
          </form>
        )}
        <Link to="/auth" className="mt-6 block text-sm text-success hover:underline">Retour à la connexion</Link>
      </div>
    </div>
  );
}
