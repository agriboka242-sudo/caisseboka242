import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/app/States";
import { MonthBars, StatCard } from "@/components/app/AdminWidgets";
import { formatXOF } from "@/lib/account";
import { adminPaymentsQuery, adminShopsQuery, effectiveStatus, lastMonths, methodLabel, type PaymentMethod } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/statistiques")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(adminShopsQuery), context.queryClient.ensureQueryData(adminPaymentsQuery)]),
  head: () => privatePageHead("Statistiques — Super Admin CaisseAfricaPOS", "Statistiques de la plateforme."),
  component: Stats,
});

function Stats() {
  const { data: shops } = useSuspenseQuery(adminShopsQuery);
  const { data: payments } = useSuspenseQuery(adminPaymentsQuery);
  const approved = payments.filter((p) => p.status === "approved");
  const months = lastMonths(12);
  const revenue = months.map((m) => approved.filter((p) => (p.decided_at ?? p.created_at).slice(0, 7) === m).reduce((a, p) => a + p.amount_xof, 0));
  const paid = shops.filter((s) => effectiveStatus(s) === "active").length;
  const byMethod = Object.entries(approved.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.method]: (acc[p.method] ?? 0) + p.amount_xof }), {}));
  return (
    <>
      <PageHeader title="Statistiques" description="Calculées à partir des paiements validés." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Taux de conversion" value={shops.length ? `${Math.round((paid / shops.length) * 100)} %` : "—"} hint="Boutiques payantes / total" />
        <StatCard label="Paiements rejetés" value={payments.filter((p) => p.status === "rejected").length} />
        <StatCard label="Panier moyen" value={approved.length ? formatXOF(Math.round(approved.reduce((a, p) => a + p.amount_xof, 0) / approved.length)) : "—"} />
      </div>
      <div className="mt-6"><MonthBars title="Revenus encaissés par mois (XOF)" months={months} values={revenue} format={(n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))} /></div>
      <div className="mt-6 rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">Revenus par mode de paiement</h2>
        {byMethod.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aucun paiement validé.</p> : (
          <ul className="mt-3 grid gap-2">{byMethod.map(([m, v]) => <li key={m} className="flex justify-between text-sm"><span>{methodLabel[m as PaymentMethod]}</span><span className="font-medium">{formatXOF(v)}</span></li>)}</ul>
        )}
      </div>
    </>
  );
}
