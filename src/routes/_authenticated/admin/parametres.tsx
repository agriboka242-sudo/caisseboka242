import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/app/States";
import { privatePageHead } from "@/lib/page-head";

const settingsQuery = queryOptions({
  queryKey: ["admin", "settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("platform_settings").select("*").maybeSingle();
    if (error) throw new Error("Impossible de charger les paramètres.");
    return data;
  },
});

export const Route = createFileRoute("/_authenticated/admin/parametres")({
  loader: ({ context }) => context.queryClient.ensureQueryData(settingsQuery),
  head: () => privatePageHead("Paramètres — Super Admin CaisseAfricaPOS", "Paramètres de la plateforme."),
  component: Settings,
});

function Settings() {
  const { data } = useSuspenseQuery(settingsQuery);
  const qc = useQueryClient();
  const [form, setForm] = useState({ support_phone: data?.support_phone ?? "", support_email: data?.support_email ?? "", payment_instructions: data?.payment_instructions ?? "" });
  const save = useMutation({
    mutationFn: async () => {
      if (form.support_email && !/^\S+@\S+\.\S+$/.test(form.support_email)) throw new Error("E-mail invalide.");
      const { error } = await supabase.from("platform_settings").update({
        support_phone: form.support_phone.trim() || null, support_email: form.support_email.trim() || null, payment_instructions: form.payment_instructions.trim() || null,
      }).eq("id", true);
      if (error) throw new Error("Enregistrement impossible.");
    },
    onSuccess: () => toast.success("Paramètres enregistrés."),
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "settings"] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return (
    <>
      <PageHeader title="Paramètres de la plateforme" description="Devise XOF · Fuseau Africa/Abidjan · Essai gratuit de 14 jours." />
      <form onSubmit={submit} className="grid max-w-xl gap-4 rounded-2xl border bg-card p-5">
        <div className="grid gap-1.5"><Label htmlFor="sp">Téléphone du support</Label><Input id="sp" maxLength={30} value={form.support_phone} onChange={(e) => setForm({ ...form, support_phone: e.target.value })} /></div>
        <div className="grid gap-1.5"><Label htmlFor="se">E-mail du support</Label><Input id="se" type="email" maxLength={120} value={form.support_email} onChange={(e) => setForm({ ...form, support_email: e.target.value })} /></div>
        <div className="grid gap-1.5"><Label htmlFor="pi">Instructions de paiement pour les commerçants</Label><Textarea id="pi" rows={5} maxLength={2000} value={form.payment_instructions} onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })} /></div>
        <Button type="submit" disabled={save.isPending} className="justify-self-start">{save.isPending ? "Enregistrement…" : "Enregistrer"}</Button>
      </form>
    </>
  );
}
