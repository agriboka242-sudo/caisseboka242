import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatQty, KIND_LABELS, movementsQuery, productsQuery } from "@/lib/inventory";
import { privatePageHead } from "@/lib/page-head";
export const Route = createFileRoute("/_authenticated/app/stocks/historique")({
  validateSearch: (s: Record<string, unknown>) => ({ product: typeof s["product"] === "string" ? s["product"] : "" }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(movementsQuery), context.queryClient.ensureQueryData(productsQuery)]),
  head: () => privatePageHead("Mouvements de stock — CaisseAfricaPOS", "Consultez les mouvements enregistrés pour votre boutique."),
  component: MovementHistory,
});
function MovementHistory() {
  const { data } = useSuspenseQuery(movementsQuery), { data: products } = useSuspenseQuery(productsQuery);
  const search = Route.useSearch(), navigate = Route.useNavigate();
  const filtered = data.filter((m) => !search.product || m.product_id === search.product);
  return <>
    <PageHeader title="Historique des mouvements" description="300 derniers mouvements" />
    <select aria-label="Produit de l'historique" value={search.product} onChange={(e) => navigate({ search: { product: e.target.value } })} className="mb-5 h-10 w-full rounded-md border bg-background px-3 text-sm sm:w-72"><option value="">Tous les produits</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
    {filtered.length === 0 ? <EmptyState icon={<History className="size-6" />} title="Aucun mouvement" /> : <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[800px] text-sm"><thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr>{["Date", "Produit", "Type", "Variation", "Stock après", "Motif"].map((h) => <th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{filtered.map((m) => <tr key={m.id}><td className="whitespace-nowrap p-4">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Abidjan" }).format(new Date(m.occurred_at))}</td><td className="p-4 font-medium">{products.find((p) => p.id === m.product_id)?.name ?? "Produit archivé"}</td><td className="p-4">{KIND_LABELS[m.kind]}</td><td className={`p-4 tabular-nums ${Number(m.quantity_delta) < 0 ? "text-destructive" : "text-success"}`}>{Number(m.quantity_delta) > 0 ? "+" : ""}{formatQty(m.quantity_delta)}</td><td className="p-4 tabular-nums">{formatQty(m.quantity_after)}</td><td className="max-w-64 break-words p-4 text-muted-foreground">{m.reason ?? "—"}</td></tr>)}</tbody></table></div>}
  </>;
}
