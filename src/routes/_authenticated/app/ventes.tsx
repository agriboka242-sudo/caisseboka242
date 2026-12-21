import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatXOF } from "@/lib/account";
import { formatQty } from "@/lib/inventory";
import { PAYMENT_LABELS, salesQuery, type PaymentMethod } from "@/lib/sales";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/ventes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(salesQuery),
  head: () => privatePageHead("Ventes — CaisseAfricaPOS", "Consultez les ventes enregistrées à la caisse."),
  component: Sales,
});

function Sales() {
  const { data } = useSuspenseQuery(salesQuery);
  const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Abidjan" });
  return (
    <>
      <PageHeader title="Ventes" description="200 dernières ventes" actions={<Button asChild><Link to="/app/caisse">Ouvrir la caisse</Link></Button>} />
      {data.length === 0 ? <EmptyState icon={<Receipt className="size-6" />} title="Aucune vente" description="Vos ventes apparaîtront ici après le premier encaissement." /> : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr>{["Date", "Articles", "Paiement", "Total"].map((h) => <th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap p-4 align-top">{fmt.format(new Date(s.sold_at))}</td>
                  <td className="p-4">{s.sale_items.map((i) => <p key={i.id}>{formatQty(i.quantity)} × {i.product_name} <span className="text-muted-foreground">({formatXOF(i.line_total_xof)})</span></p>)}</td>
                  <td className="p-4 align-top">{PAYMENT_LABELS[s.payment_method as PaymentMethod] ?? s.payment_method}</td>
                  <td className="p-4 align-top font-semibold tabular-nums">{formatXOF(s.total_xof)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
