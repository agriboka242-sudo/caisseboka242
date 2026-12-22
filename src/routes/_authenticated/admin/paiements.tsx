import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, FileText, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
import { formatDate, formatXOF } from "@/lib/account";
import { adminPaymentsQuery, methodLabel, openProof } from "@/lib/admin";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/admin/paiements")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminPaymentsQuery),
  head: () =>
    privatePageHead(
      "Paiements à vérifier — Super Admin CaisseAfricaPOS",
      "Validez ou rejetez les paiements déclarés.",
    ),
  component: Pending,
});

type Decision = { id: string; approve: boolean; shop: string; amount: number };

function Pending() {
  const { data, isFetching, refetch } = useSuspenseQuery({
    ...adminPaymentsQuery,
    refetchInterval: 30_000,
  });
  const qc = useQueryClient();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [receipt, setReceipt] = useState<{ id: string; shop: string; amount: number } | null>(null);
  const pending = data.filter((p) => p.status === "pending");

  async function refreshPayments() {
    const result = await refetch();
    if (result.error) toast.error("Impossible d'actualiser les paiements. Réessayez.");
  }

  const receive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("confirm_payment_received", { p_payment_id: id });
      if (error) throw new Error("Confirmation de réception impossible. Réessayez.");
    },
    onSuccess: () => {
      toast.success("Réception confirmée, commerçant notifié. L'abonnement reste à valider.");
      setReceipt(null);
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });

  const review = useMutation({
    mutationFn: async (d: Decision) => {
      const { error } = await supabase.rpc("review_payment", {
        payment_id: d.id,
        approve: d.approve,
        note,
      });
      if (error)
        throw new Error(
          error.message.includes("Montant")
            ? "Montant inférieur au prix du forfait."
            : error.message.includes("déjà")
              ? "Ce paiement a déjà été traité."
              : "Décision impossible. Réessayez.",
        );
      return d;
    },
    onSuccess: (d) => {
      toast.success(d.approve ? "Paiement approuvé, abonnement activé." : "Paiement rejeté.");
      setDecision(null);
      setNote("");
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin"] }),
  });

  return (
    <>
      <PageHeader
        title="Paiements à vérifier"
        description={`${pending.length} paiement(s) en attente.`}
        actions={
          <Button variant="outline" onClick={refreshPayments} disabled={isFetching}>
            <RefreshCw className={isFetching ? "size-4 animate-spin" : "size-4"} />
            {isFetching ? "Actualisation…" : "Actualiser"}
          </Button>
        }
      />
      {pending.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="size-6" />}
          title="Aucun paiement en attente"
          description="Les paiements déclarés par les commerçants apparaîtront ici."
        />
      ) : (
        <div className="grid gap-3">
          {pending.map((p) => (
            <div
              key={p.id}
              className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{p.shops?.name ?? "Boutique"}</p>
                <p className="text-lg font-bold">
                  {formatXOF(p.amount_xof)}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    · {p.plans?.name}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {methodLabel[p.method]} · Réf. <span className="font-mono">{p.reference}</span> ·{" "}
                  {formatDate(p.created_at)}
                </p>
                {p.received_at && (
                  <p className="mt-1 text-sm text-success">
                    Réception confirmée le {formatDate(p.received_at)}
                  </p>
                )}
                {p.plans && p.amount_xof < p.plans.price_xof && (
                  <p className="text-sm text-destructive">
                    Montant inférieur au prix du forfait ({formatXOF(p.plans.price_xof)}).
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!p.proof_path}
                  onClick={() =>
                    p.proof_path &&
                    openProof(p.proof_path).catch((e: Error) => toast.error(e.message))
                  }
                >
                  <FileText /> {p.proof_path ? "Preuve" : "Sans preuve"}
                </Button>
                {!p.received_at && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setReceipt({ id: p.id, shop: p.shops?.name ?? "", amount: p.amount_xof })
                    }
                  >
                    <BadgeCheck /> Confirmer la réception
                  </Button>
                )}
                <Button
                  size="sm"
                  onClick={() =>
                    setDecision({
                      id: p.id,
                      approve: true,
                      shop: p.shops?.name ?? "",
                      amount: p.amount_xof,
                    })
                  }
                >
                  <CheckCircle2 /> Approuver
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setDecision({
                      id: p.id,
                      approve: false,
                      shop: p.shops?.name ?? "",
                      amount: p.amount_xof,
                    })
                  }
                >
                  <XCircle /> Rejeter
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <AlertDialog
        open={!!receipt}
        onOpenChange={(value) => {
          if (!value && !receive.isPending) setReceipt(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la réception du paiement ?</AlertDialogTitle>
            <AlertDialogDescription>
              {receipt && `${receipt.shop} — ${formatXOF(receipt.amount)}. `}Confirmez uniquement
              après réception de l'argent. Le commerçant sera notifié, sans activation de son
              abonnement. Votre identité et la date seront enregistrées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={receive.isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={receive.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (receipt) receive.mutate(receipt.id);
              }}
            >
              {receive.isPending ? "Enregistrement…" : "Confirmer la réception"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={!!decision}
        onOpenChange={(o) => {
          if (!o && !review.isPending) {
            setDecision(null);
            setNote("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {decision?.approve ? "Approuver ce paiement ?" : "Rejeter ce paiement ?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {decision && `${decision.shop} — ${formatXOF(decision.amount)}. `}
              {decision?.approve
                ? "L'abonnement de la boutique sera activé ou prolongé."
                : "La boutique ne sera pas activée."}{" "}
              Votre identité et la date seront enregistrées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            placeholder="Note (facultatif)"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={review.isPending}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={review.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (decision) review.mutate(decision);
              }}
            >
              {review.isPending ? "Enregistrement…" : "Confirmer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
