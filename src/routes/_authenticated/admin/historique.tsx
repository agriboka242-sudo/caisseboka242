import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatDate, formatXOF } from "@/lib/account";
import { adminPaymentsQuery, adminProfilesQuery, methodLabel, openProof, paymentStatusLabel } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/historique")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(adminPaymentsQuery), context.queryClient.ensureQueryData(adminProfilesQuery)]),
  head: () => privatePageHead("Historique des paiements — Super Admin CaisseAfricaPOS", "Tous les paiements et décisions."),
  component: HistoryPage,
});

function HistoryPage() {
  const { data } = useSuspenseQuery(adminPaymentsQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const who = (id: string | null) => (id ? profiles.find((p) => p.id === id)?.full_name ?? "Super Admin" : "—");
  return (
    <>
      <PageHeader title="Historique des paiements" description={`${data.length} paiement(s).`} />
      {data.length === 0 ? <EmptyState icon={<History className="size-6" />} title="Aucun paiement enregistré" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Boutique</TableHead><TableHead>Montant</TableHead><TableHead>Mode</TableHead><TableHead>Référence</TableHead><TableHead>Statut</TableHead><TableHead>Décision</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDate(p.created_at)}</TableCell>
                  <TableCell className="font-medium">{p.shops?.name}</TableCell>
                  <TableCell>{formatXOF(p.amount_xof)}</TableCell>
                  <TableCell>{methodLabel[p.method]}</TableCell>
                  <TableCell className="font-mono text-xs">{p.reference}</TableCell>
                  <TableCell><Badge variant={p.status === "rejected" ? "destructive" : "secondary"}>{paymentStatusLabel[p.status]}</Badge></TableCell>
                  <TableCell className="text-xs">{p.decided_at ? `${who(p.decided_by)}, ${formatDate(p.decided_at)}` : "—"}{p.decision_note && <div className="text-muted-foreground">{p.decision_note}</div>}</TableCell>
                  <TableCell>{p.proof_path && <Button variant="ghost" size="sm" onClick={() => openProof(p.proof_path!).catch((e: Error) => toast.error(e.message))}>Preuve</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
