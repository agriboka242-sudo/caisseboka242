import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BarChart3, Package, Receipt, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatXOF } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";
import {
  reportBucketLabel,
  reportPeriods,
  reportQuery,
  summarizeSales,
  type ReportPeriod,
} from "@/lib/reports";

export const Route = createFileRoute("/_authenticated/app/rapports")({
  validateSearch: (search: Record<string, unknown>) => ({
    days: [7, 30, 90, 365].includes(Number(search.days))
      ? (Number(search.days) as ReportPeriod)
      : 30,
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(reportQuery(30)),
  head: () =>
    privatePageHead(
      "Rapports — CaisseAfricaPOS",
      "Analysez les ventes, produits et moyens de paiement de votre boutique.",
    ),
  component: Reports,
});

function Reports() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const days = search.days;
  const { data: sales } = useSuspenseQuery(reportQuery(days));
  const report = summarizeSales(sales, days);
  const maxAmount = Math.max(1, ...report.buckets.map((bucket) => bucket.amount));

  return (
    <>
      <PageHeader
        title="Rapports"
        description="Suivez les ventes, les produits populaires et les moyens de paiement."
        actions={
          <select
            aria-label="Période du rapport"
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={days}
            onChange={(event) =>
              navigate({ search: { days: Number(event.target.value) as ReportPeriod } })
            }
          >
            {reportPeriods.map((option) => (
              <option key={option.days} value={option.days}>
                {option.label}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          icon={<Wallet className="size-5 text-success" />}
          label="Chiffre d'affaires"
          value={formatXOF(report.total)}
        />
        <SummaryCard
          icon={<Receipt className="size-5 text-success" />}
          label="Nombre de ventes"
          value={report.count}
        />
        <SummaryCard
          icon={<BarChart3 className="size-5 text-success" />}
          label="Panier moyen"
          value={formatXOF(report.average)}
        />
      </div>

      <section className="mt-6 rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">
          {report.bucketByDay ? "Ventes par jour" : "Ventes par mois"}
        </h2>
        {report.count === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Aucune vente sur cette période.</p>
        ) : (
          <div className="mt-5 overflow-x-auto pb-2">
            <div className="flex h-52 min-w-max items-end gap-3">
              {report.buckets.map(({ key, amount }) => (
                <div key={key} className="flex h-full w-14 flex-col items-center justify-end gap-2">
                  <span className="text-center text-[10px] font-medium tabular-nums">
                    {amount ? formatXOF(amount) : "—"}
                  </span>
                  <div
                    className="w-full rounded-t-md bg-success"
                    role="img"
                    aria-label={`${reportBucketLabel(key, report.bucketByDay)} : ${formatXOF(amount)}`}
                    style={{ height: `${amount ? Math.max(4, (amount / maxAmount) * 100) : 0}%` }}
                  />
                  <span className="text-center text-[10px] text-muted-foreground">
                    {reportBucketLabel(key, report.bucketByDay)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Moyens de paiement</h2>
          {report.methods.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">Aucun paiement sur cette période.</p>
          ) : (
            <ul className="mt-4 divide-y">
              {report.methods.map((method) => (
                <li
                  key={method.method}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{method.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {method.count} vente{method.count === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatXOF(method.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border bg-card p-5">
          <h2 className="font-semibold">Produits les plus vendus</h2>
          {report.products.length === 0 ? (
            <EmptyState icon={<Package className="size-5" />} title="Aucune vente à analyser" />
          ) : (
            <ol className="mt-4 divide-y">
              {report.products.map((product, index) => (
                <li
                  key={product.name}
                  className="flex items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{product.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {product.quantity} vendu{product.quantity === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatXOF(product.total)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </>
  );
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        {icon}
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
