import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  CircleAlert,
  Package,
  Plus,
  Receipt,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/States";
import { accountQueryOptions, formatDate, formatXOF, trialDaysLeft } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";
import { productsQuery, stockLevel } from "@/lib/inventory";
import { PAYMENT_LABELS, salesQuery, type PaymentMethod } from "@/lib/sales";

export const Route = createFileRoute("/_authenticated/app/")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productsQuery),
      context.queryClient.ensureQueryData(salesQuery),
    ]),
  head: () =>
    privatePageHead(
      "Tableau de bord — CaisseAfricaPOS",
      "Suivez l'activité et l'abonnement de votre boutique CaisseAfricaPOS.",
    ),
  component: Dashboard,
});

function Dashboard() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: sales } = useSuspenseQuery(salesQuery);
  const active = products.filter((p) => !p.is_archived);
  const shop = data?.shop;
  const firstName = data?.profile?.full_name?.split(" ")[0];
  const lowStock = active.filter((p) => stockLevel(p) === "low");
  const outOfStock = active.filter((p) => stockLevel(p) === "out");
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Abidjan",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const todaySales = sales.filter((sale) => {
    const saleKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Abidjan",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(sale.sold_at));
    return saleKey === todayKey;
  });
  const todayTotal = todaySales.reduce((sum, sale) => sum + sale.total_xof, 0);
  const recentSales = sales.slice(0, 5);
  const saleTime = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Abidjan",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <>
      <PageHeader
        title={firstName ? `Bonjour ${firstName}` : "Bonjour"}
        description={shop ? `Boutique : ${shop.name}` : undefined}
        actions={
          <Button asChild>
            <Link to="/app/caisse">
              <ShoppingCart className="size-4" />
              Ouvrir la caisse
            </Link>
          </Button>
        }
      />
      {shop && shop.subscription_status === "trialing" && (
        <div className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-2xl bg-primary p-5 text-primary-foreground sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <CalendarClock className="size-8 text-success" />
          <div className="min-w-0">
            <p className="font-semibold">
              Essai gratuit : {trialDaysLeft(shop.trial_ends_at)} jour(s) restant(s)
            </p>
            <p className="text-sm text-primary-foreground/70">
              Se termine le {formatDate(shop.trial_ends_at, shop.timezone)}
            </p>
          </div>
          <Button asChild variant="secondary" className="col-span-2 sm:col-span-1">
            <Link to="/app/abonnement">Payer mon forfait</Link>
          </Button>
        </div>
      )}
      {!shop && (
        <EmptyState
          title="Aucune boutique liée à ce compte"
          description="Votre boutique n'a pas été trouvée. Contactez l'équipe CaisseAfricaPOS."
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Ventes aujourd'hui</p>
            <Wallet className="size-5 text-success" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{formatXOF(todayTotal)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {todaySales.length} vente{todaySales.length > 1 ? "s" : ""}
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Produits actifs</p>
            <Package className="size-5 text-success" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{active.length}</p>
          <Link
            to="/app/produits"
            search={{ q: "", category: "", archived: false }}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success"
          >
            Voir le catalogue <ArrowRight className="size-3" />
          </Link>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Stocks faibles</p>
            <CircleAlert className="size-5 text-amber-600" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{lowStock.length}</p>
          <Link
            to="/app/stocks"
            search={{ q: "", level: "low" }}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success"
          >
            Voir les stocks <ArrowRight className="size-3" />
          </Link>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Ruptures</p>
            <Receipt className="size-5 text-destructive" />
          </div>
          <p className="mt-3 text-2xl font-bold tabular-nums">{outOfStock.length}</p>
          <Link
            to="/app/stocks"
            search={{ q: "", level: "out" }}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-success"
          >
            Approvisionner <ArrowRight className="size-3" />
          </Link>
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]">
        <section className="rounded-2xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="font-semibold">Dernières ventes</h2>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/app/ventes">Tout voir</Link>
            </Button>
          </div>
          {recentSales.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Receipt className="size-6" />}
                title="Aucune vente"
                description="La première vente effectuée à la caisse apparaîtra ici."
              />
            </div>
          ) : (
            <ul className="divide-y">
              {recentSales.map((sale) => (
                <li key={sale.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Receipt className="size-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {sale.sale_items
                        .map((item) => item.product_name)
                        .slice(0, 2)
                        .join(", ")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {saleTime.format(new Date(sale.sold_at))} ·{" "}
                      {PAYMENT_LABELS[sale.payment_method as PaymentMethod] ?? sale.payment_method}
                    </p>
                  </div>
                  <p className="text-sm font-bold tabular-nums">{formatXOF(sale.total_xof)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Actions rapides</h2>
          <div className="mt-4 grid gap-2">
            <Button asChild className="justify-between">
              <Link to="/app/caisse">
                <span className="flex items-center gap-2">
                  <ShoppingCart className="size-4" />
                  Nouvelle vente
                </span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link to="/app/produits" search={{ q: "", category: "", archived: false }}>
                <span className="flex items-center gap-2">
                  <Plus className="size-4" />
                  Ajouter un produit
                </span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="justify-between">
              <Link to="/app/stocks" search={{ q: "", level: "all" }}>
                <span className="flex items-center gap-2">
                  <Package className="size-4" />
                  Gérer les stocks
                </span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
        </aside>
      </div>
    </>
  );
}
