import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarClock, Package, Receipt, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/States";
import { accountQueryOptions, formatDate, trialDaysLeft } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";
import { productsQuery, stockLevel } from "@/lib/inventory";

export const Route = createFileRoute("/_authenticated/app/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  head: () => privatePageHead("Tableau de bord — AFRICAPOS", "Suivez l'activité et l'abonnement de votre boutique AFRICAPOS."),
  component: Dashboard,
});

function Dashboard() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  const { data: products } = useSuspenseQuery(productsQuery);
  const active = products.filter((p) => !p.is_archived);
  const shop = data?.shop;
  const firstName = data?.profile?.full_name?.split(" ")[0];

  return (
    <>
      <PageHeader title={firstName ? `Bonjour ${firstName}` : "Bonjour"} description={shop ? `Boutique : ${shop.name}` : undefined} />
      {shop && shop.subscription_status === "trialing" && (
        <div className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl bg-primary p-5 text-primary-foreground sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <CalendarClock className="size-8 text-success" />
          <div className="min-w-0">
            <p className="font-semibold">Essai gratuit : {trialDaysLeft(shop.trial_ends_at)} jour(s) restant(s)</p>
            <p className="text-sm text-primary-foreground/70">Se termine le {formatDate(shop.trial_ends_at, shop.timezone)}</p>
          </div>
          <Button asChild variant="secondary" className="col-span-2 sm:col-span-1"><Link to="/app/abonnement">Payer mon forfait</Link></Button>
        </div>
      )}
      {!shop && (
        <EmptyState title="Aucune boutique liée à ce compte" description="Votre boutique n'a pas été trouvée. Contactez l'équipe AFRICAPOS." />
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <EmptyState icon={<Wallet className="size-6" />} title="Aucune vente" description="Vos ventes apparaîtront ici dès l'ouverture de la caisse." />
        <div className="rounded-lg border bg-card p-5"><Package className="mb-3 size-6 text-success" /><h2 className="font-semibold">{active.length} produit{active.length > 1 ? "s" : ""}</h2><p className="mt-1 text-sm text-muted-foreground">{active.filter((p) => stockLevel(p) === "low").length} stock(s) faible(s) · {active.filter((p) => stockLevel(p) === "out").length} rupture(s)</p><Button asChild variant="link" className="mt-3 px-0"><Link to="/app/produits" search={{ q: "", category: "", archived: false }}>Voir le catalogue</Link></Button></div>
        <EmptyState icon={<Receipt className="size-6" />} title="Aucun reçu" description="Les reçus seront générés à chaque encaissement." />
      </div>
    </>
  );
}
