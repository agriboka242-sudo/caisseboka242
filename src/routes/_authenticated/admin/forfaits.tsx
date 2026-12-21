import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Package } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatXOF } from "@/lib/account";
import { adminPlansQuery } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/forfaits")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminPlansQuery),
  head: () => privatePageHead("Forfaits — Super Admin CaisseAfricaPOS", "Gérez les forfaits d'abonnement."),
  component: Plans,
});

function Plans() {
  const { data } = useSuspenseQuery(adminPlansQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: "", price: "", days: "30" });
  const create = useMutation({
    mutationFn: async () => {
      const price = Number(form.price), days = Number(form.days);
      if (form.name.trim().length < 2 || !Number.isInteger(price) || price <= 0 || !Number.isInteger(days) || days < 1 || days > 366) throw new Error("Vérifiez le nom, le prix (XOF entier) et la durée (1 à 366 jours).");
      const { error } = await supabase.from("plans").insert({ name: form.name.trim(), price_xof: price, duration_days: days });
      if (error) throw new Error("Création impossible.");
    },
    onSuccess: () => { toast.success("Forfait créé."); setForm({ name: "", price: "", days: "30" }); },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "plans"] }),
  });
  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("plans").update({ is_active }).eq("id", id);
      if (error) throw new Error("Mise à jour impossible.");
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "plans"] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  return (
    <>
      <PageHeader title="Gestion des forfaits" description="Les forfaits actifs sont proposés aux commerçants." />
      <form onSubmit={submit} className="mb-6 grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <div className="grid gap-1.5"><Label htmlFor="pn">Nom</Label><Input id="pn" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div className="grid gap-1.5"><Label htmlFor="pp">Prix (XOF)</Label><Input id="pp" inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
        <div className="grid gap-1.5"><Label htmlFor="pd">Durée (jours)</Label><Input id="pd" inputMode="numeric" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></div>
        <Button type="submit" disabled={create.isPending}>Ajouter</Button>
      </form>
      {data.length === 0 ? <EmptyState icon={<Package className="size-6" />} title="Aucun forfait" description="Créez votre premier forfait ci-dessus." /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((p) => (
            <div key={p.id} className="rounded-2xl border bg-card p-5">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <h3 className="truncate font-semibold">{p.name}</h3>
                <Switch checked={p.is_active} aria-label="Actif" onCheckedChange={(v) => toggle.mutate({ id: p.id, is_active: v })} />
              </div>
              <p className="mt-2 text-2xl font-bold">{formatXOF(p.price_xof)}</p>
              <p className="text-sm text-muted-foreground">{p.duration_days} jours · {p.is_active ? "Actif" : "Désactivé"}</p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
