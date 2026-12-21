import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/app/States";
import { StatCard, MonthBars } from "@/components/app/AdminWidgets";
import { adminPaymentsQuery, adminShopsQuery, countByMonth, effectiveStatus, lastMonths } from "@/lib/admin";
import { formatXOF } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(adminShopsQuery), context.queryClient.ensureQueryData(adminPaymentsQuery)]),
  head: () => privatePageHead("Dashboard — Super Admin CaisseAfricaPOS", "Vue d'ensemble de la plateforme CaisseAfricaPOS."),
  component: AdminHome,
});

function AdminHome() {
  const { data: shops } = useSuspenseQuery(adminShopsQuery);
  const { data: payments } = useSuspenseQuery(adminPaymentsQuery);
  const statuses = shops.map((s) => effectiveStatus(s));
  const approved = payments.filter((p) => p.status === "approved");
  const months = lastMonths(6);
  const cards = [
    { label: "Boutiques au total", value: shops.length },
    { label: "Boutiques actives", value: statuses.filter((s) => s === "active" || s === "trialing").length, hint: "Essai ou abonnement en cours" },
    { label: "En essai gratuit", value: statuses.filter((s) => s === "trialing").length },
    { label: "Abonnements payants", value: statuses.filter((s) => s === "active").length },
    { label: "Abonnements expirés", value: statuses.filter((s) => s === "expired").length },
    { label: "Paiements en attente", value: payments.filter((p) => p.status === "pending").length },
    { label: "Revenus encaissés", value: formatXOF(approved.reduce((a, p) => a + p.amount_xof, 0)) },
  ];
  return (
    <>
      <PageHeader title="Dashboard" description="Données réelles de la plateforme." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map((c) => <StatCard key={c.label} {...c} />)}</div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <MonthBars title="Nouvelles boutiques (6 mois)" months={months} values={countByMonth(shops.map((s) => s.created_at), months)} />
        <MonthBars title="Abonnements payés validés (6 mois)" months={months} values={countByMonth(approved.map((p) => p.decided_at ?? p.created_at), months)} />
      </div>
    </>
  );
}
