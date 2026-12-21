import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowDownUp, ImageIcon, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/app/States";
import { ProductDialog } from "@/components/app/ProductDialog";
import { MovementDialog } from "@/components/app/MovementDialog";
import { StockBadge } from "@/components/app/StockBadge";
import { accountQueryOptions, formatXOF } from "@/lib/account";
import { categoriesQuery, dbMessage, formatQty, photoUrl, productsQuery, type Product } from "@/lib/inventory";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/produits")({
  validateSearch: (s: Record<string, unknown>) => ({ q: typeof s["q"] === "string" ? s["q"] : "", category: typeof s["category"] === "string" ? s["category"] : "", archived: s["archived"] === true }),
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(productsQuery), context.queryClient.ensureQueryData(categoriesQuery)]),
  head: () => privatePageHead("Produits — CaisseAfricaPOS", "Gérez le catalogue de votre boutique, ses prix et ses stocks."),
  component: Products,
});
function Photo({ product }: { product: Product }) {
  const { data } = useQuery({ queryKey: ["inventory", "photo", product.photo_path], queryFn: () => photoUrl(product.photo_path), staleTime: 45 * 60 * 1000 });
  return <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">{data ? <img src={data} alt={product.name} className="size-full object-contain" /> : <ImageIcon className="size-5 text-muted-foreground" />}</div>;
}
function Products() {
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: account } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const search = Route.useSearch(), navigate = Route.useNavigate();
  const [editor, setEditor] = useState<Product | "new" | null>(null);
  const [movement, setMovement] = useState<Product | null>(null);
  const change = useMutation({
    mutationFn: async ({ p, action }: { p: Product; action: "archive" | "restore" | "delete" }) => {
      const result = action === "delete" ? await supabase.from("products").delete().eq("id", p.id).select("id").single() : await supabase.from("products").update({ is_archived: action === "archive" }).eq("id", p.id).select("id").single();
      if (result.error) throw new Error(dbMessage(result.error.message, "Opération impossible."));
      if (action === "delete" && p.photo_path) await supabase.storage.from("product-photos").remove([p.photo_path]);
    },
    onSuccess: () => toast.success("Catalogue mis à jour."), onError: (e) => toast.error(e.message), onSettled: () => qc.invalidateQueries({ queryKey: ["inventory"] }),
  });
  const term = search.q.toLocaleLowerCase();
  const filtered = products.filter((p) => p.is_archived === search.archived && (!search.category || p.category_id === search.category) && [p.name, p.sku, p.barcode].some((v) => v?.toLocaleLowerCase().includes(term)));
  return <>
    <PageHeader title="Produits" description="Catalogue de votre boutique" actions={<Button onClick={() => setEditor("new")}><Plus className="size-4" />Nouveau produit</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
      <Input aria-label="Rechercher un produit" placeholder="Nom, SKU ou code-barres" value={search.q} onChange={(e) => navigate({ search: { ...search, q: e.target.value }, replace: true })} />
      <select aria-label="Filtrer par catégorie" className="h-10 rounded-md border bg-background px-3 text-sm" value={search.category} onChange={(e) => navigate({ search: { ...search, category: e.target.value }, replace: true })}><option value="">Toutes les catégories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <Button variant={search.archived ? "secondary" : "outline"} onClick={() => navigate({ search: { ...search, archived: !search.archived } })}><Archive className="size-4" />{search.archived ? "Archivés" : "Actifs"}</Button>
    </div>
    {filtered.length === 0 ? <EmptyState icon={<Package className="size-6" />} title={products.length ? "Aucun résultat" : "Aucun produit"} /> : <div className="overflow-x-auto rounded-lg border bg-card"><table className="w-full min-w-[800px] text-sm">
      <thead className="border-b bg-muted/50 text-left text-muted-foreground"><tr>{["Produit", "Catégorie", "Achat / Vente", "Stock", "État", "Actions"].map((h) => <th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead>
      <tbody className="divide-y">{filtered.map((p) => <tr key={p.id}>
        <td className="p-4"><div className="flex items-center gap-3"><Photo product={p} /><div><p className="max-w-64 break-words font-semibold">{p.name}</p><p className="text-xs text-muted-foreground">{p.sku ?? "Sans SKU"}{p.barcode ? ` · ${p.barcode}` : ""}</p></div></div></td>
        <td className="p-4">{categories.find((c) => c.id === p.category_id)?.name ?? "—"}</td>
        <td className="p-4"><p>{formatXOF(p.sale_price_xof)}</p><p className="text-xs text-muted-foreground">Achat : {formatXOF(p.purchase_price_xof)}</p></td>
        <td className="p-4 tabular-nums">{formatQty(p.quantity)} <span className="text-muted-foreground">{p.unit}</span></td><td className="p-4"><StockBadge product={p} /></td>
        <td className="p-4"><div className="flex gap-1"><Button variant="ghost" size="icon" title="Modifier" aria-label={`Modifier ${p.name}`} onClick={() => setEditor(p)}><Pencil className="size-4" /></Button>{!p.is_archived && <Button variant="ghost" size="icon" title="Mouvement de stock" aria-label={`Stock ${p.name}`} onClick={() => setMovement(p)}><ArrowDownUp className="size-4" /></Button>}<Button variant="ghost" size="icon" title={p.is_archived ? "Restaurer" : "Archiver"} aria-label={`${p.is_archived ? "Restaurer" : "Archiver"} ${p.name}`} disabled={change.isPending} onClick={() => change.mutate({ p, action: p.is_archived ? "restore" : "archive" })}>{p.is_archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}</Button><Button variant="ghost" size="icon" title="Supprimer" aria-label={`Supprimer ${p.name}`} disabled={change.isPending} onClick={() => { if (confirm(`Supprimer « ${p.name} » ? Un produit avec du stock ou un historique doit être archivé.`)) change.mutate({ p, action: "delete" }); }}><Trash2 className="size-4" /></Button></div></td>
      </tr>)}</tbody>
    </table></div>}
    {editor && account?.shop && <ProductDialog product={editor === "new" ? null : editor} categories={categories} shopId={account.shop.id} onClose={() => setEditor(null)} />}
    {movement && <MovementDialog key={movement.id} products={products} open onOpenChange={(v) => { if (!v) setMovement(null); }} initialProductId={movement.id} />}
  </>;
}
