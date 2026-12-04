import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BarChart3, Boxes, CheckCircle2, ShoppingCart, Smartphone, Users, Wifi } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/app/PublicLayout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AFRICAPOS — La caisse des commerçants d'Afrique francophone" },
      { name: "description", content: "Encaissez, suivez votre stock et pilotez votre boutique en XOF. Essai gratuit de 14 jours, sans engagement." },
      { property: "og:title", content: "AFRICAPOS — La caisse des commerçants d'Afrique francophone" },
      { property: "og:description", content: "Encaissez, suivez votre stock et pilotez votre boutique. Essai gratuit 14 jours." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const pillars = [
  { icon: ShoppingCart, title: "Caisse rapide", text: "Encaissez en quelques secondes, en francs CFA, depuis un téléphone, une tablette ou un ordinateur." },
  { icon: Boxes, title: "Stock maîtrisé", text: "Suivez vos produits et vos quantités pour ne plus jamais tomber en rupture sans le savoir." },
  { icon: BarChart3, title: "Chiffres clairs", text: "Visualisez vos ventes du jour, de la semaine et du mois sans tableur." },
  { icon: Smartphone, title: "Mobile Money", text: "Pensé pour les habitudes de paiement locales : espèces et paiements mobiles." },
];

function Index() {
  return (
    <PublicLayout>
      <section className="bg-hero text-primary-foreground">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 md:grid-cols-[1.1fr_0.9fr] md:py-28">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/15 bg-primary-foreground/5 px-3 py-1 text-xs font-medium">
              <span className="size-1.5 rounded-full bg-success" /> Lancement en Côte d'Ivoire
            </span>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">
              La caisse moderne des <span className="text-success">commerçants africains</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-primary-foreground/75">
              AFRICAPOS réunit encaissement, stock et suivi des ventes dans un seul outil simple, en français et en XOF.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-12 bg-success px-6 text-success-foreground hover:bg-success/90">
                <Link to="/auth" search={{ mode: "signup" }}>Démarrer l'essai gratuit <ArrowRight /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-12 border-primary-foreground/25 bg-transparent px-6 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                <Link to="/fonctionnalites">Découvrir</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-primary-foreground/70">
              {["14 jours gratuits", "Sans carte bancaire", "Sans engagement"].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-success" />{t}</li>
              ))}
            </ul>
          </div>
          <div className="relative hidden md:block" aria-hidden="true">
            <div className="absolute inset-0 rounded-3xl bg-success/20 blur-3xl" />
            <div className="relative rounded-3xl border border-primary-foreground/10 bg-primary-foreground/5 p-6 backdrop-blur">
              <div className="flex items-center justify-between text-sm text-primary-foreground/60"><span>Nouvelle vente</span><Wifi className="size-4" /></div>
              <div className="mt-6 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-xl bg-primary-foreground/5 p-3">
                    <div className="size-9 rounded-lg bg-primary-foreground/10" />
                    <div className="h-2.5 flex-1 rounded-full bg-primary-foreground/15" />
                    <div className="h-2.5 w-14 rounded-full bg-success/50" />
                  </div>
                ))}
              </div>
              <div className="mt-6 rounded-xl bg-success p-4 text-center font-semibold text-success-foreground">Encaisser</div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="max-w-2xl text-3xl font-bold tracking-tight">Tout ce qu'il faut pour gérer votre boutique au quotidien.</h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border bg-card p-6 transition-shadow hover:shadow-elegant">
              <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground"><Icon className="size-5" /></div>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="grid items-center gap-6 rounded-3xl bg-primary p-10 text-primary-foreground md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-2xl font-bold">Une boutique, un administrateur, zéro complication.</h2>
            <p className="mt-2 text-primary-foreground/70"><Users className="mr-2 inline size-4" />Créez votre compte et votre boutique en moins de deux minutes.</p>
          </div>
          <Button asChild size="lg" className="h-12 bg-success text-success-foreground hover:bg-success/90">
            <Link to="/auth" search={{ mode: "signup" }}>Créer ma boutique</Link>
          </Button>
        </div>
      </section>
    </PublicLayout>
  );
}
