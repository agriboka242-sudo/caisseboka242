import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/app/States";
import { accountQueryOptions } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/parametres")({
  head: () => privatePageHead("Paramètres — CaisseAfricaPOS", "Modifiez votre profil et les informations de votre boutique CaisseAfricaPOS."),
  component: Settings,
});

function Settings() {
  const { data } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (v: { full_name: string; phone: string; shop_name: string }) => {
      if (!data) throw new Error("no account");
      const p = await supabase.from("profiles").update({ full_name: v.full_name, phone: v.phone }).eq("id", data.userId);
      if (p.error) throw p.error;
      if (data.shop) {
        const s = await supabase.from("shops").update({ name: v.shop_name }).eq("id", data.shop.id);
        if (s.error) throw s.error;
      }
    },
    onSuccess: () => { toast.success("Modifications enregistrées."); qc.invalidateQueries({ queryKey: ["account"] }); },
    onError: () => toast.error("Enregistrement impossible. Réessayez."),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    save.mutate({ full_name: String(f.get("full_name") ?? "").trim(), phone: String(f.get("phone") ?? "").trim(), shop_name: String(f.get("shop_name") ?? "").trim() });
  }

  return (
    <>
      <PageHeader title="Paramètres" description="Votre profil et votre boutique." />
      <form onSubmit={onSubmit} className="grid max-w-xl gap-5 rounded-2xl border bg-card p-6">
        <div className="grid gap-1.5"><Label htmlFor="full_name">Nom complet</Label><Input id="full_name" name="full_name" defaultValue={data?.profile?.full_name ?? ""} /></div>
        <div className="grid gap-1.5"><Label htmlFor="phone">Téléphone</Label><Input id="phone" name="phone" type="tel" defaultValue={data?.profile?.phone ?? ""} /></div>
        <div className="grid gap-1.5"><Label htmlFor="shop_name">Nom de la boutique</Label><Input id="shop_name" name="shop_name" required defaultValue={data?.shop?.name ?? ""} /></div>
        <dl className="grid grid-cols-3 gap-3 rounded-xl bg-muted p-4 text-sm">
          <div><dt className="text-muted-foreground">Pays</dt><dd className="font-medium">{data?.shop?.country_code ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">Devise</dt><dd className="font-medium">{data?.shop?.currency ?? "—"}</dd></div>
          <div className="min-w-0"><dt className="text-muted-foreground">Fuseau</dt><dd className="truncate font-medium">{data?.shop?.timezone ?? "—"}</dd></div>
        </dl>
        <Button type="submit" disabled={save.isPending} className="justify-self-start">{save.isPending && <Loader2 className="animate-spin" />}Enregistrer</Button>
      </form>
    </>
  );
}
