import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatDate, trialDaysLeft } from "@/lib/account";
import { adminShopsQuery, effectiveStatus, statusLabel } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/abonnements")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminShopsQuery),
  head: () => privatePageHead("Abonnements — Super Admin CaisseAfricaPOS", "Suivi des abonnements CaisseAfricaPOS."),
  component: Subs,
});

function Subs() {
  const { data } = useSuspenseQuery(adminShopsQuery);
  return (
    <>
      <PageHeader title="Gestion des abonnements" description="Un abonnement devient actif uniquement par validation d'un paiement." />
      {data.length === 0 ? <EmptyState icon={<CreditCard className="size-6" />} title="Aucun abonnement" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Boutique</TableHead><TableHead>Statut</TableHead><TableHead>Forfait</TableHead><TableHead>Échéance</TableHead><TableHead>Jours restants</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((s) => {
                const end = s.subscription_status === "active" && s.current_period_end ? s.current_period_end : s.trial_ends_at;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell><Badge variant="secondary">{statusLabel[effectiveStatus(s)]}</Badge></TableCell>
                    <TableCell>{s.plans?.name ?? "Essai"}</TableCell>
                    <TableCell>{formatDate(end)}</TableCell>
                    <TableCell>{trialDaysLeft(end)}</TableCell>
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
