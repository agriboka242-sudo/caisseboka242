import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Tags, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, PageHeader } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";
import { categoriesQuery, dbMessage, productsQuery } from "@/lib/inventory";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/categories")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(categoriesQuery), context.queryClient.ensureQueryData(productsQuery)]),
  head: () => privatePageHead("Catégories — CaisseAfricaPOS", "Organisez vos produits."),
  component: Categories,
});

function Categories() {
  const { data: cats } = useSuspenseQuery(categoriesQuery);
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: account } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["inventory"] });
  const create = useMutation({
    mutationFn: async () => {
      if (!account?.shop) throw new Error("Boutique introuvable.");
      const n = name.trim();
      if (n.length < 1 || n.length > 60) throw new Error("Nom requis (60 caractères max).");
      const { error } = await supabase.from("categories").insert({ shop_id: account.shop.id, name: n });
      if (error) throw new Error(dbMessage(error.message, "Création impossible."));
    },
    onSuccess: () => { toast.success("Catégorie créée."); setName(""); },
    onError: (e) => toast.error(e.message),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (error) throw new Error("Suppression impossible.");
    },
    onSuccess: () => toast.success("Catégorie supprimée. Ses produits restent sans catégorie."),
    onError: (e) => toast.error(e.message),
    onSettled: refresh,
  });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  return (
    <>
      <PageHeader title="Catégories" description="Regroupez vos produits pour les retrouver plus vite." />
      <form onSubmit={submit} className="mb-6 grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-1.5"><Label htmlFor="cn">Nouvelle catégorie</Label><Input id="cn" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" disabled={create.isPending}>Ajouter</Button>
      </form>
      {cats.length === 0 ? <EmptyState icon={<Tags className="size-6" />} title="Aucune catégorie" description="Créez votre première catégorie ci-dessus." /> : (
        <ul className="divide-y rounded-2xl border bg-card">
          {cats.map((c) => {
            const count = products.filter((p) => p.category_id === c.id).length;
            return (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4">
                <div className="min-w-0"><p className="truncate font-medium">{c.name}</p><p className="text-sm text-muted-foreground">{count} produit{count > 1 ? "s" : ""}</p></div>
                <Button variant="ghost" size="icon" aria-label={`Supprimer ${c.name}`} onClick={() => { if (confirm(`Supprimer la catégorie « ${c.name} » ?`)) remove.mutate(c.id); }}><Trash2 className="size-4" /></Button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
