import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatDate } from "@/lib/account";
import { adminProfilesQuery, adminShopsQuery } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/commercants")({
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(adminShopsQuery)]),
  head: () => privatePageHead("Commerçants — Super Admin CaisseAfricaPOS", "Comptes commerçants CaisseAfricaPOS."),
  component: Merchants,
});

function Merchants() {
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data: shops } = useSuspenseQuery(adminShopsQuery);
  const merchants = profiles.filter((p) => p.roles.includes("merchant"));
  return (
    <>
      <PageHeader title="Gestion des commerçants" description={`${merchants.length} compte(s) commerçant.`} />
      {merchants.length === 0 ? <EmptyState icon={<Users className="size-6" />} title="Aucun commerçant inscrit" /> : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Nom</TableHead><TableHead>Téléphone</TableHead><TableHead>Boutique</TableHead><TableHead>Inscription</TableHead></TableRow></TableHeader>
            <TableBody>
              {merchants.map((m) => {
                const shop = shops.find((s) => s.owner_id === m.id);
                return (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">{m.full_name ?? "—"}</TableCell>
                    <TableCell>{m.phone ?? "—"}</TableCell>
                    <TableCell>{shop ? shop.name : <Badge variant="outline">Configuration non terminée</Badge>}</TableCell>
                    <TableCell>{formatDate(m.created_at)}</TableCell>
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
