import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDownUp, Boxes, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/app/States";
import { StockBadge } from "@/components/app/StockBadge";
import { MovementDialog } from "@/components/app/MovementDialog";
import { formatQty, productsQuery, stockLevel, unitLabel } from "@/lib/inventory";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/stocks/")({
  validateSearch: (s: Record<string, unknown>) => ({ q: typeof s["q"] === "string" ? s["q"] : "", level: typeof s["level"] === "string" ? s["level"] : "all" }),
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  head: () => privatePageHead("Stocks — CaisseAfricaPOS", "Suivez les quantités, les ruptures et les inventaires de votre boutique."),
  component: Stocks,
});
function Stocks() {
  const { data } = useSuspenseQuery(productsQuery);
  const search = Route.useSearch(), navigate = Route.useNavigate();
  const [movement, setMovement] = useState<{ id?: string; kind: "entry" | "inventory" } | null>(null);
  const active = data.filter((p) => !p.is_archived);
  const filtered = active.filter((p) => p.name.toLowerCase().includes(search.q.toLowerCase()) && (search.level === "all" || stockLevel(p) === search.level));
  return <>
    <PageHeader title="Stocks" description="Disponibilité et mouvements" actions={<div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to="/app/stocks/historique" search={{ product: "" }}><History className="size-4" />Historique</Link></Button><Button onClick={() => setMovement({ kind: "entry" })}><ArrowDownUp className="size-4" />Mouvement</Button></div>} />
    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">{[{ key: "all", label: "Produits actifs", value: active.length }, { key: "low", label: "Stocks faibles", value: active.filter((p) => stockLevel(p) === "low").length }, { key: "out", label: "Ruptures", value: active.filter((p) => stockLevel(p) === "out").length }].map((stat) => <div key={stat.key} className="border-b pb-4"><p className="text-sm text-muted-foreground">{stat.label}</p><p className="mt-1 text-3xl font-bold tabular-nums">{stat.value}</p></div>)}</div>
    <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_auto_auto]"><Input aria-label="Rechercher un stock" placeholder="Rechercher un produit" value={search.q} onChange={(e) => navigate({ search: { ...search, q: e.target.value }, replace: true })} /><select aria-label="État du stock" className="h-10 rounded-md border bg-background px-3 text-sm" value={search.level} onChange={(e) => navigate({ search: { ...search, level: e.target.value } })}><option value="all">Tous les états</option><option value="low">Stocks faibles</option><option value="out">Ruptures</option><option value="ok">En stock</option></select><Button variant="outline" onClick={() => setMovement({ kind: "inventory" })}>Inventaire</Button></div>
    {filtered.length === 0 ? <EmptyState icon={<Boxes className="size-6" />} title="Aucun produit dans cette sélection" /> : <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[600px] text-sm"><thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr>{["Produit", "Quantité", "Seuil", "État", ""].map((h) => <th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y">{filtered.map((p) => <tr key={p.id}><td className="p-4 font-medium">{p.name}</td><td className="p-4 tabular-nums">{formatQty(p.quantity)} {unitLabel(p.unit)}</td><td className="p-4 tabular-nums">{formatQty(p.alert_threshold)}</td><td className="p-4"><StockBadge product={p} /></td><td className="p-4 text-right"><Button variant="ghost" size="icon" title="Mouvement de stock" aria-label={`Mouvement ${p.name}`} onClick={() => setMovement({ id: p.id, kind: "entry" })}><ArrowDownUp className="size-4" /></Button></td></tr>)}</tbody></table></div>}
    {movement && <MovementDialog key={`${movement.id ?? "all"}-${movement.kind}`} products={data} open onOpenChange={(open) => { if (!open) setMovement(null); }} initialProductId={movement.id} initialKind={movement.kind} />}
  </>;
}
