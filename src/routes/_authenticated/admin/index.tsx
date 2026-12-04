import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/app/States";
import { privatePageHead } from "@/lib/page-head";

const statsQuery = queryOptions({
  queryKey: ["admin", "stats"],
  queryFn: async () => {
    const [all, trial, active] = await Promise.all([
      supabase.from("shops").select("id", { count: "exact", head: true }),
      supabase.from("shops").select("id", { count: "exact", head: true }).eq("subscription_status", "trialing"),
      supabase.from("shops").select("id", { count: "exact", head: true }).eq("subscription_status", "active"),
    ]);
    const err = all.error ?? trial.error ?? active.error;
    if (err) throw new Error("Impossible de charger les statistiques.");
    return { total: all.count ?? 0, trialing: trial.count ?? 0, active: active.count ?? 0 };
  },
});

export const Route = createFileRoute("/_authenticated/admin/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(statsQuery),
  head: () => privatePageHead("Super Admin — AFRICAPOS", "Consultez les boutiques et les abonnements de la plateforme AFRICAPOS."),
  component: AdminHome,
});

function AdminHome() {
  const { data } = useSuspenseQuery(statsQuery);
  const cards = [
    { label: "Boutiques inscrites", value: data.total },
    { label: "En essai gratuit", value: data.trialing },
    { label: "Abonnements actifs", value: data.active },
  ];
  return (
    <>
      <PageHeader title="Vue d'ensemble" description="Données réelles de la plateforme." />
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border bg-card p-6">
            <p className="text-sm text-muted-foreground">{c.label}</p>
            <p className="mt-2 text-3xl font-bold">{c.value}</p>
          </div>
        ))}
      </div>
    </>
  );
}
