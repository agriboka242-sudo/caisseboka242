import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatDate } from "@/lib/account";
import { adminShopsQuery, effectiveStatus, statusLabel } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/boutiques")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminShopsQuery),
  head: () => privatePageHead("Boutiques — Super Admin CaisseAfricaPOS", "Boutiques inscrites sur CaisseAfricaPOS."),
  component: Shops,
});

function Shops() {
  const { data } = useSuspenseQuery(adminShopsQuery);
  return (
    <>
      <PageHeader title="Gestion des boutiques" description={`${data.length} boutique(s) inscrite(s).`} />
      {data.length === 0 ? <EmptyState icon={<Store className="size-6" />} title="Aucune boutique inscrite" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Boutique</TableHead><TableHead>Pays</TableHead><TableHead>Statut</TableHead><TableHead>Forfait</TableHead><TableHead>Inscription</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.country_code}</TableCell>
                  <TableCell><Badge variant="secondary">{statusLabel[effectiveStatus(s)]}</Badge></TableCell>
                  <TableCell>{s.plans?.name ?? "—"}</TableCell>
                  <TableCell>{formatDate(s.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
