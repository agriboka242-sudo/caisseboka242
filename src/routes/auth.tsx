import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Logo } from "@/components/app/Logo";
import { SocialButtons } from "@/components/app/SocialButtons";
import { accountQueryOptions, authErrorMessage, homePathFor } from "@/lib/account";
import { useHydrated } from "@/hooks/use-hydrated";

type Mode = "signin" | "signup";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: Mode } =>
    s["mode"] === "signup" ? { mode: "signup" } : {},
  head: () => ({
    meta: [
      { title: "Connexion — AFRICAPOS" },
      { name: "description", content: "Connectez-vous ou créez votre boutique AFRICAPOS. Essai gratuit 14 jours." },
      { property: "og:title", content: "Connexion — AFRICAPOS" },
      { property: "og:description", content: "Connectez-vous ou créez votre boutique AFRICAPOS." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode = "signin" } = Route.useSearch();
  const navigate = useNavigate();
  const hydrated = useHydrated();
  const account = useQuery({ ...accountQueryOptions(), enabled: hydrated });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (account.data) navigate({ to: homePathFor(account.data), replace: true });
  }, [account.data, navigate]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "").trim();
    const password = String(f.get("password") ?? "");
    setPending(true);
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setError(authErrorMessage(error.message));
      else await account.refetch();
    } else {
      const shopName = String(f.get("shop_name") ?? "").trim();
      const fullName = String(f.get("full_name") ?? "").trim();
      if (password.length < 8) {
        setError("Le mot de passe doit contenir au moins 8 caractères.");
        setPending(false);
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + "/auth",
          data: { full_name: fullName, shop_name: shopName, phone: String(f.get("phone") ?? "").trim() },
        },
      });
      if (error) setError(authErrorMessage(error.message));
      else if (!data.session) setSentTo(email);
    }
    setPending(false);
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-hero p-10 text-primary-foreground lg:flex">
        <Logo inverted />
        <div>
          <h2 className="text-3xl font-bold leading-tight">Gérez votre boutique<br />en toute simplicité.</h2>
          <p className="mt-3 text-primary-foreground/70">14 jours d'essai gratuit, sans engagement.</p>
        </div>
        <p className="text-sm text-primary-foreground/50">Côte d'Ivoire · XOF · Français</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden"><Logo /></div>
          {sentTo ? (
            <div className="text-center">
              <MailCheck className="mx-auto size-12 text-success" />
              <h1 className="mt-4 text-2xl font-bold">Vérifiez votre e-mail</h1>
              <p className="mt-2 text-sm text-muted-foreground">Un lien de confirmation a été envoyé à <strong>{sentTo}</strong>. Cliquez dessus pour activer votre boutique.</p>
              <Button variant="outline" className="mt-6" onClick={() => setSentTo(null)}>Retour</Button>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold">{mode === "signin" ? "Connexion" : "Créer ma boutique"}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {mode === "signin" ? "Pas encore de compte ? " : "Déjà inscrit ? "}
                <Link to="/auth" search={mode === "signin" ? { mode: "signup" } : {}} className="font-medium text-success hover:underline">
                  {mode === "signin" ? "Essai gratuit 14 jours" : "Se connecter"}
                </Link>
              </p>
              <div className="mt-6"><SocialButtons /></div>
              <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
              <form onSubmit={onSubmit} className="grid gap-4" key={mode}>
                {mode === "signup" && (
                  <>
                    <Field id="full_name" label="Nom complet" required autoComplete="name" />
                    <Field id="shop_name" label="Nom de la boutique" required />
                    <Field id="phone" label="Téléphone (facultatif)" type="tel" autoComplete="tel" />
                  </>
                )}
                <Field id="email" label="E-mail" type="email" required autoComplete="email" />
                <Field id="password" label="Mot de passe" type="password" required autoComplete={mode === "signin" ? "current-password" : "new-password"} />
                {mode === "signin" && (
                  <Link to="/mot-de-passe-oublie" className="-mt-2 text-right text-xs text-muted-foreground hover:text-foreground">Mot de passe oublié ?</Link>
                )}
                {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
                <Button type="submit" disabled={pending} className="h-11">
                  {pending && <Loader2 className="animate-spin" />}
                  {mode === "signin" ? "Se connecter" : "Créer mon compte"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ id, label, ...props }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} className="h-11" {...props} />
    </div>
  );
}
