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
  Store,
  CreditCard,
  Users,
  Clock,
  History,
  Package,
  BarChart3,
  ScrollText,
  Settings,
} from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { ErrorState, LoadingScreen } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";

const items: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/commercants", label: "Commerçants", icon: Users },
  { to: "/admin/boutiques", label: "Boutiques", icon: Store },
  { to: "/admin/abonnements", label: "Abonnements", icon: CreditCard },
  { to: "/admin/paiements", label: "Paiements à vérifier", icon: Clock },
  { to: "/admin/historique", label: "Historique des paiements", icon: History },
  { to: "/admin/forfaits", label: "Forfaits", icon: Package },
  { to: "/admin/statistiques", label: "Statistiques", icon: BarChart3 },
  { to: "/admin/audit", label: "Journaux d'audit", icon: ScrollText },
  { to: "/admin/parametres", label: "Paramètres", icon: Settings },
];

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const account = await context.queryClient.ensureQueryData(accountQueryOptions());
    if (!account?.roles.includes("super_admin")) throw redirect({ to: "/acces-refuse" });
  },
  pendingComponent: () => <LoadingScreen />,
  errorComponent: AdminError,
  component: AdminLayout,
});

function AdminLayout() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  return (
    <AppShell
      items={items}
      badge="Super Admin"
      userLabel={data?.email ?? data?.phone ?? ""}
      home="/admin"
    >
      <Outlet />
    </AppShell>
  );
}

function AdminError({ error, reset }: ErrorComponentProps) {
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
