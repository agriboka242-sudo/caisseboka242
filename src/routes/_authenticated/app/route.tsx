import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  BarChart3,
  Tags,
  Boxes,
  CreditCard,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { ErrorState, LoadingScreen } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";
import { merchantDestination } from "@/lib/onboarding";
import { hasBillingAccess } from "@/lib/admin";
import { NotificationBell } from "@/components/app/NotificationBell";

import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";

const items: NavItem[] = [
  { to: "/app", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { to: "/app/caisse", label: "Caisse", icon: ShoppingCart },
  { to: "/app/produits", label: "Produits", icon: Package },
  { to: "/app/categories", label: "Catégories", icon: Tags },
  { to: "/app/stocks", label: "Stocks", icon: Boxes },
  { to: "/app/ventes", label: "Ventes", icon: Receipt },
  { to: "/app/rapports", label: "Rapports", icon: BarChart3 },
  { to: "/app/abonnement", label: "Abonnement", icon: CreditCard },
  { to: "/app/parametres", label: "Paramètres", icon: Settings },
];

export const Route = createFileRoute("/_authenticated/app")({
  beforeLoad: async ({ context, location }) => {
    const account = await context.queryClient.ensureQueryData(accountQueryOptions());
    const destination = merchantDestination(account);
    if (destination !== "/app") throw redirect({ to: destination });
    if (
      account?.shop &&
      !hasBillingAccess(account.shop) &&
      location.pathname !== "/app/abonnement"
    ) {
      throw redirect({ to: "/app/abonnement" });
    }
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(accountQueryOptions()),
  pendingComponent: () => <LoadingScreen />,
  errorComponent: MerchantError,
  component: MerchantLayout,
});

function MerchantLayout() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  const navigate = useNavigate();
  const billingAccess = data?.shop ? hasBillingAccess(data.shop) : false;
  const visibleItems = billingAccess
    ? items
    : items.filter((item) => item.to === "/app/abonnement");

  useEffect(() => {
    if (!data?.shop) return;
    const enforceBillingAccess = () => {
      if (
        !hasBillingAccess(data.shop) &&
        window.location.pathname !== `${import.meta.env.BASE_URL}app/abonnement`
      ) {
        void navigate({ to: "/app/abonnement", replace: true });
      }
    };
    enforceBillingAccess();
    const interval = window.setInterval(() => {
      enforceBillingAccess();
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [data?.shop, navigate]);

  return (
    <AppShell
      items={visibleItems}
      badge={data?.shop?.name ?? "Espace commerçant"}
      userLabel={data?.email ?? data?.phone ?? ""}
      home="/app"
      headerActions={data && billingAccess ? <NotificationBell userId={data.userId} /> : null}
    >
      <Outlet />
    </AppShell>
  );
}

function MerchantError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="p-8">
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => {
          router.invalidate();
          reset();
        }}
      />
    </div>
  );
}
