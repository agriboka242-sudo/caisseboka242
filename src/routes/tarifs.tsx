import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/app/PublicLayout";

export const Route = createFileRoute("/tarifs")({
  head: () => ({
    meta: [
      { title: "Tarifs — CaisseAfricaPOS" },
      {
        name: "description",
        content: "Un abonnement mensuel simple en XOF, avec 14 jours d'essai gratuit.",
      },
      { property: "og:title", content: "Tarifs — CaisseAfricaPOS" },
      {
        property: "og:description",
        content: "Abonnement mensuel simple, 14 jours d'essai gratuit.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pricing,
});

function Pricing() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p className="text-sm font-semibold text-success">Tarifs</p>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">
          Un abonnement mensuel, sans surprise.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Testez toutes les fonctionnalités gratuitement pendant 14 jours.
        </p>
        <div className="mx-auto mt-12 max-w-md rounded-3xl border bg-card p-8 text-left shadow-elegant">
          <h2 className="font-semibold">Abonnement Boutique</h2>
          <p className="mt-4 text-3xl font-bold">
            5 000 XOF <span className="text-base font-medium text-muted-foreground">/ mois</span>
          </p>
          <p className="text-sm text-muted-foreground">Facturé mensuellement, sans engagement</p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "14 jours d'essai gratuit",
              "1 boutique, 1 administrateur",
              "Caisse, stock et rapports",
              "Sans engagement",
            ].map((f) => (
              <li key={f} className="flex items-center gap-2">
                <Check className="size-4 text-success" />
                {f}
              </li>
            ))}
          </ul>
          <Button
            asChild
            className="mt-8 h-11 w-full bg-success text-success-foreground hover:bg-success/90"
          >
            <Link to="/auth" search={{ mode: "signup" }}>
              Commencer l'essai
            </Link>
          </Button>
        </div>
      </section>
    </PublicLayout>
  );
}
