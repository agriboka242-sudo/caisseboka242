import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { LayoutDashboard, Package, Receipt, Settings, ShoppingCart, BarChart3, Tags, Boxes } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { ErrorState, LoadingScreen } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";
import { merchantDestination } from "@/lib/onboarding";

const items: NavItem[] = [
  { to: "/app", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { to: "/app", label: "Caisse", icon: ShoppingCart, soon: true },
  { to: "/app/produits", label: "Produits", icon: Package },
  { to: "/app/categories", label: "Catégories", icon: Tags },
  { to: "/app/stocks", label: "Stocks", icon: Boxes },
  { to: "/app", label: "Ventes", icon: Receipt, soon: true },
  { to: "/app", label: "Rapports", icon: BarChart3, soon: true },
  { to: "/app/parametres", label: "Paramètres", icon: Settings },
];

export const Route = createFileRoute("/_authenticated/app")({
  beforeLoad: async ({ context }) => {
    const account = await context.queryClient.ensureQueryData(accountQueryOptions());
    const destination = merchantDestination(account);
    if (destination !== "/app") throw redirect({ to: destination });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(accountQueryOptions()),
  pendingComponent: () => <LoadingScreen />,
  errorComponent: MerchantError,
  component: MerchantLayout,
});

function MerchantLayout() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  return (
    <AppShell items={items} badge={data?.shop?.name ?? "Espace commerçant"} userLabel={data?.email ?? ""} home="/app">
      <Outlet />
    </AppShell>
  );
}

function MerchantError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="p-8">
      <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => { router.invalidate(); reset(); }} />
    </div>
  );
}
