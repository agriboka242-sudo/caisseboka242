import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/app/States";
import { formatDate } from "@/lib/account";
import { privatePageHead } from "@/lib/page-head";

const shopsQuery = queryOptions({
  queryKey: ["admin", "shops"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("shops")
      .select("id, name, country_code, subscription_status, trial_ends_at, created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Impossible de charger les boutiques.");
    return data;
  },
});

const statusLabel: Record<string, string> = { trialing: "Essai", active: "Actif", past_due: "Impayé", canceled: "Résilié", expired: "Expiré" };

export const Route = createFileRoute("/_authenticated/admin/boutiques")({
  loader: ({ context }) => context.queryClient.ensureQueryData(shopsQuery),
  head: () => privatePageHead("Boutiques — Super Admin AFRICAPOS", "Consultez les boutiques inscrites et leur statut d'abonnement AFRICAPOS."),
  component: Shops,
});

function Shops() {
  const { data } = useSuspenseQuery(shopsQuery);
  return (
    <>
      <PageHeader title="Boutiques" description="Les 100 dernières inscriptions." />
      {data.length === 0 ? (
        <EmptyState icon={<Store className="size-6" />} title="Aucune boutique inscrite" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Boutique</TableHead><TableHead>Pays</TableHead><TableHead>Statut</TableHead><TableHead>Fin d'essai</TableHead><TableHead>Inscription</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.country_code}</TableCell>
                  <TableCell><Badge variant="secondary">{statusLabel[s.subscription_status] ?? s.subscription_status}</Badge></TableCell>
                  <TableCell>{formatDate(s.trial_ends_at)}</TableCell>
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
