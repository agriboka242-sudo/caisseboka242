import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/States";
import { adminProfilesQuery } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

const auditQuery = queryOptions({
  queryKey: ["admin", "audit"],
  queryFn: async () => {
    const { data, error } = await supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error("Impossible de charger le journal.");
    return data;
  },
});

const actionLabel: Record<string, string> = { payment_approved: "Paiement approuvé", payment_rejected: "Paiement rejeté", insert: "Création", update: "Modification" };
const entityLabel: Record<string, string> = { payments: "Paiement", plans: "Forfait", platform_settings: "Paramètres" };

export const Route = createFileRoute("/_authenticated/admin/audit")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(auditQuery), context.queryClient.ensureQueryData(adminProfilesQuery)]),
  head: () => privatePageHead("Journaux d'audit — Super Admin CaisseAfricaPOS", "Actions sensibles effectuées sur la plateforme."),
  component: Audit,
});

function Audit() {
  const { data } = useSuspenseQuery(auditQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Abidjan" });
  return (
    <>
      <PageHeader title="Journaux d'audit" description="Les 200 dernières actions. Lecture seule." />
      {data.length === 0 ? <EmptyState icon={<ScrollText className="size-6" />} title="Aucune action enregistrée" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Auteur</TableHead><TableHead>Action</TableHead><TableHead>Élément</TableHead><TableHead>Détails</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((l) => {
                const d = l.details as Record<string, unknown>;
                return (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap">{fmt.format(new Date(l.created_at))}</TableCell>
                    <TableCell>{profiles.find((p) => p.id === l.actor_id)?.full_name ?? (l.actor_id ? "Super Admin" : "Système")}</TableCell>
                    <TableCell>{actionLabel[l.action] ?? l.action}</TableCell>
                    <TableCell>{entityLabel[l.entity_type] ?? l.entity_type}</TableCell>
                    <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{typeof d["reference"] === "string" ? `Réf. ${d["reference"]}` : ""}{typeof d["note"] === "string" ? ` — ${d["note"]}` : ""}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
