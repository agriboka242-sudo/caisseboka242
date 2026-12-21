import { createFileRoute, Link } from "@tanstack/react-router";
import { BarChart3, Boxes, Globe2, Lock, ShoppingCart, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/app/PublicLayout";

export const Route = createFileRoute("/fonctionnalites")({
  head: () => ({
    meta: [
      { title: "Fonctionnalités — CaisseAfricaPOS" },
      { name: "description", content: "Caisse, stock, rapports et paiements locaux : découvrez ce que CaisseAfricaPOS apporte à votre commerce." },
      { property: "og:title", content: "Fonctionnalités — CaisseAfricaPOS" },
      { property: "og:description", content: "Caisse, stock, rapports et paiements locaux pour votre commerce." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Features,
});

const items = [
  { icon: ShoppingCart, title: "Point de vente", text: "Une caisse claire pour enregistrer chaque vente et éditer un reçu." },
  { icon: Boxes, title: "Gestion du stock", text: "Catalogue produits, quantités et alertes de stock bas." },
  { icon: BarChart3, title: "Rapports", text: "Ventes par jour, par produit et par moyen de paiement." },
  { icon: Smartphone, title: "Paiements locaux", text: "Espèces et Mobile Money, adaptés aux usages ivoiriens." },
  { icon: Globe2, title: "Pensé pour l'Afrique", text: "Français, XOF et fuseau horaire Africa/Abidjan par défaut." },
  { icon: Lock, title: "Données protégées", text: "Chaque boutique n'accède qu'à ses propres données." },
];

function Features() {
  return (
    <PublicLayout>
      <section className="mx-auto max-w-6xl px-4 py-20">
        <p className="text-sm font-semibold text-success">Fonctionnalités</p>
        <h1 className="mt-2 max-w-2xl text-4xl font-extrabold tracking-tight">Un outil complet, sans la complexité.</h1>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border bg-card p-6">
              <Icon className="size-6 text-success" />
              <h2 className="mt-4 font-semibold">{title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
        <Button asChild size="lg" className="mt-12 bg-success text-success-foreground hover:bg-success/90">
          <Link to="/auth" search={{ mode: "signup" }}>Essayer gratuitement 14 jours</Link>
        </Button>
      </section>
    </PublicLayout>
  );
}
