import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { LayoutDashboard, Store, CreditCard, Users } from "lucide-react";
import { AppShell, type NavItem } from "@/components/app/AppShell";
import { ErrorState, LoadingScreen } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";

const items: NavItem[] = [
  { to: "/admin", label: "Vue d'ensemble", icon: LayoutDashboard, exact: true },
  { to: "/admin/boutiques", label: "Boutiques", icon: Store },
  { to: "/admin", label: "Abonnements", icon: CreditCard, soon: true },
  { to: "/admin", label: "Utilisateurs", icon: Users, soon: true },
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
    <AppShell items={items} badge="Super Admin" userLabel={data?.email ?? ""} home="/admin">
      <Outlet />
    </AppShell>
  );
}

function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="p-8">
      <ErrorState message={error instanceof Error ? error.message : undefined} onRetry={() => { router.invalidate(); reset(); }} />
    </div>
  );
}
