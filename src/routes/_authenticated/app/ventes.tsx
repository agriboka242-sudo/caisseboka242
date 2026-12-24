import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Receipt, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState, PageHeader } from "@/components/app/States";
import { accountQueryOptions, formatXOF } from "@/lib/account";
import { formatQty } from "@/lib/inventory";
import { deleteSale, PAYMENT_LABELS, salesQuery, type PaymentMethod, type Sale, type SaleOperation } from "@/lib/sales";
import { pendingOfflineOperations, type OfflineOperation } from "@/lib/offline";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/ventes")({
  loader: ({ context }) => context.queryClient.ensureQueryData(salesQuery),
  head: () =>
    privatePageHead("Ventes — CaisseAfricaPOS", "Consultez les ventes enregistrées à la caisse."),
  component: Sales,
});

function Sales() {
  const { data } = useSuspenseQuery(salesQuery);
  const { data: account } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const [toDelete, setToDelete] = useState<Sale | null>(null);
  const [pendingSales, setPendingSales] = useState<OfflineOperation[]>([]);
  const userId = account?.userId;
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const operations = userId ? await pendingOfflineOperations(userId) : [];
      if (active) setPendingSales(operations.filter((operation) => operation.kind === "sale"));
    };
    const onQueueChange = () => { void refresh(); };
    void refresh();
    window.addEventListener("offline-queue-updated", onQueueChange);
    window.addEventListener("offline-sync-complete", onQueueChange);
    return () => {
      active = false;
      window.removeEventListener("offline-queue-updated", onQueueChange);
      window.removeEventListener("offline-sync-complete", onQueueChange);
    };
  }, [userId]);
  const remove = useMutation({
    mutationFn: (sale: Sale) => deleteSale(sale.id),
    onSuccess: () => {
      toast.success("Vente supprimée. Le stock a été restauré.");
      setToDelete(null);
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["sales", "list"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
    },
  });
  const fmt = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Africa/Abidjan",
  });
  return (
    <>
      <PageHeader
        title="Ventes"
        description="200 dernières ventes"
        actions={
          <Button asChild>
            <Link to="/app/caisse">Ouvrir la caisse</Link>
          </Button>
        }
      />
      {pendingSales.length > 0 && (
        <section className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <h2 className="font-semibold">Ventes en attente de synchronisation</h2>
          <p className="mt-1 text-sm">Ces ventes sont enregistrées sur cet appareil et ne sont pas encore confirmées dans Supabase.</p>
          <ul className="mt-3 divide-y divide-amber-200">
            {pendingSales.map((entry) => {
              const op = entry.payload as SaleOperation;
              const total = op.lines.reduce(
                (sum, line) => sum + Math.round(line.quantity * (op.unitPrices[line.productId] ?? 0)),
                0,
              );
              return (
                <li key={entry.id} className="flex justify-between gap-4 py-2 text-sm">
                  <span>{fmt.format(new Date(op.soldAt))}</span>
                  <strong>{formatXOF(total)}</strong>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {data.length === 0 ? (
        <EmptyState
          icon={<Receipt className="size-6" />}
          title="Aucune vente"
          description="Vos ventes apparaîtront ici après le premier encaissement."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b bg-muted/50 text-left text-muted-foreground">
              <tr>
                {["Date", "Articles", "Paiement", "Total", ""].map((h, index) => (
                  <th key={`${h}-${index}`} className="p-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap p-4 align-top">
                    {fmt.format(new Date(s.sold_at))}
                  </td>
                  <td className="p-4">
                    {s.sale_items.map((i) => (
                      <p key={i.id}>
                        {formatQty(i.quantity)} × {i.product_name}{" "}
                        <span className="text-muted-foreground">
                          ({formatXOF(i.line_total_xof)})
                        </span>
                      </p>
                    ))}
                  </td>
                  <td className="p-4 align-top">
                    {PAYMENT_LABELS[s.payment_method as PaymentMethod] ?? s.payment_method}
                  </td>
                  <td className="p-4 align-top font-semibold tabular-nums">
                    {formatXOF(s.total_xof)}
                  </td>
                  <td className="p-4 align-top text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      aria-label={`Supprimer la vente du ${fmt.format(new Date(s.sold_at))}`}
                      onClick={() => setToDelete(s)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AlertDialog
        open={!!toDelete}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette vente ?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete
                ? `La vente de ${formatXOF(toDelete.total_xof)} du ${fmt.format(new Date(toDelete.sold_at))} sera supprimée. Les articles vendus seront remis en stock.`
                : "Cette action est irréversible."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (toDelete) remove.mutate(toDelete);
              }}
            >
              {remove.isPending ? "Suppression…" : "Supprimer la vente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
