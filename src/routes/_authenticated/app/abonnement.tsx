import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Clock, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, PageHeader } from "@/components/app/States";
import {
  accountQueryOptions,
  formatDate,
  formatXOF,
  trialDaysLeft,
  type Shop,
} from "@/lib/account";
import {
  effectiveStatus,
  methodLabel,
  paymentStatusLabel,
  statusLabel,
  type PaymentMethod,
} from "@/lib/admin";
import {
  activePlansQuery,
  declarationError,
  declarePayment,
  mobileMethods,
  myPaymentsQuery,
  paymentInfoQuery,
} from "@/lib/billing";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/abonnement")({
  loader: async ({ context }) => {
    const account = await context.queryClient.ensureQueryData(accountQueryOptions());
    await Promise.all([
      context.queryClient.ensureQueryData(activePlansQuery),
      context.queryClient.ensureQueryData(paymentInfoQuery),
      account?.shop ? context.queryClient.ensureQueryData(myPaymentsQuery(account.shop.id)) : null,
    ]);
  },
  head: () =>
    privatePageHead("Abonnement — CaisseAfricaPOS", "Payez votre forfait CaisseAfricaPOS par mobile money."),
  component: Subscription,
});

function Subscription() {
  const { data: account } = useSuspenseQuery({
    ...accountQueryOptions(),
    refetchInterval: 30_000,
  });
  const shop = account?.shop;
  if (!shop) return <EmptyState title="Aucune boutique liée à ce compte" />;
  return <SubscriptionFor shop={shop} />;
}

function SubscriptionFor({ shop }: { shop: Shop }) {
  const qc = useQueryClient();
  const { data: plans } = useSuspenseQuery(activePlansQuery);
  const { data: info } = useSuspenseQuery(paymentInfoQuery);
  const { data: payments } = useSuspenseQuery(myPaymentsQuery(shop.id));
  const pending = payments.find((p) => p.status === "pending");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const plan = plans.find((p) => p.id === planId);
  const [method, setMethod] = useState<PaymentMethod>(mobileMethods[0]!);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);

  const status = effectiveStatus(shop);
  const end =
    shop.subscription_status === "active" && shop.current_period_end
      ? shop.current_period_end
      : shop.trial_ends_at;
  const currentPlan = plans.find((p) => p.id === shop.plan_id)?.name;

  const send = useMutation({
    mutationFn: async () => {
      if (!plan) throw new Error("Choisissez un forfait.");
      const value = amount === "" ? plan.price_xof : Number(amount);
      const err = declarationError({
        planPrice: plan.price_xof,
        amount: value,
        method,
        reference,
        proof,
        hasPending: !!pending,
      });
      if (err) throw new Error(err);
      await declarePayment({
        shopId: shop.id,
        planId: plan.id,
        amount: value,
        method,
        reference,
        proof,
      });
    },
    onSuccess: () => {
      toast.success("Paiement déclaré. Il sera vérifié par l'équipe CaisseAfricaPOS.");
      setReference("");
      setAmount("");
      setProof(null);
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["billing", "payments", shop.id] }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate();
  };

  return (
    <>
      <PageHeader
        title="Abonnement"
        description="Payez votre forfait par mobile money. Votre abonnement est activé après vérification du paiement."
      />

      <div className="mb-6 grid gap-1 rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">
            {currentPlan ??
              (shop.subscription_status === "trialing" ? "Essai gratuit" : "Aucun forfait")}
          </h2>
          <Badge variant="secondary">{statusLabel[status]}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {status === "expired"
            ? `Terminé le ${formatDate(end, shop.timezone)}.`
            : status === "trialing" || status === "active"
              ? `${trialDaysLeft(end)} jour(s) restant(s) · jusqu'au ${formatDate(end, shop.timezone)}.`
              : "Abonnement inactif."}
        </p>
      </div>

      {status === "expired" && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-5"
        >
          <h2 className="font-semibold">L'accès à la boutique est suspendu</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Vos produits, stocks et ventes sont conservés. Déclarez le paiement de votre forfait
            ci-dessous. L'équipe réactivera l'accès après vérification.
          </p>
        </div>
      )}

      {pending ? (
        <div className="mb-6 grid grid-cols-[auto_minmax(0,1fr)] gap-4 rounded-2xl border border-success/40 bg-card p-5">
          <Clock className="size-6 text-success" />
          <div className="min-w-0">
            <p className="font-semibold">Paiement en attente de vérification</p>
            <p className="text-sm text-muted-foreground">
              {formatXOF(pending.amount_xof)} · {pending.plans?.name} ·{" "}
              {methodLabel[pending.method]} · Réf.{" "}
              <span className="font-mono">{pending.reference}</span> · déclaré le{" "}
              {formatDate(pending.created_at, shop.timezone)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Votre abonnement sera activé dès que le paiement aura été reçu et validé.
            </p>
          </div>
        </div>
      ) : plans.length === 0 ? (
        <div className="mb-6">
          <EmptyState
            icon={<CreditCard className="size-6" />}
            title="Aucun forfait disponible pour le moment"
            description="Les forfaits seront affichés ici dès leur publication."
          />
        </div>
      ) : (
        <form onSubmit={submit} className="mb-6 grid gap-5 rounded-2xl border bg-card p-5">
          <fieldset className="grid gap-2">
            <legend className="mb-2 font-semibold">1. Choisissez votre forfait</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {plans.map((p) => (
                <label
                  key={p.id}
                  className={`cursor-pointer rounded-xl border p-4 ${p.id === planId ? "border-success ring-2 ring-success/30" : ""}`}
                >
                  <input
                    type="radio"
                    name="plan"
                    className="sr-only"
                    checked={p.id === planId}
                    onChange={() => {
                      setPlanId(p.id);
                      setAmount("");
                    }}
                  />
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-xl font-bold">{formatXOF(p.price_xof)}</span>
                  <span className="block text-sm text-muted-foreground">
                    {p.duration_days} jours
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <h2 className="mb-2 font-semibold">2. Envoyez le paiement par mobile money</h2>
            {info?.payment_instructions ? (
              <p className="whitespace-pre-line rounded-xl bg-muted p-4 text-sm">
                {info.payment_instructions}
              </p>
            ) : (
              <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">
                Les instructions de paiement ne sont pas encore renseignées. Contactez l'équipe
                CaisseAfricaPOS avant d'envoyer de l'argent.
              </p>
            )}
            {(info?.support_phone || info?.support_email) && (
              <p className="mt-2 text-sm text-muted-foreground">
                Assistance : {[info.support_phone, info.support_email].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>

          <div className="grid gap-4">
            <h2 className="font-semibold">3. Déclarez votre paiement</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="method">Moyen de paiement</Label>
                <select
                  id="method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="h-9 rounded-md border bg-background px-3 text-sm"
                >
                  {mobileMethods.map((m) => (
                    <option key={m} value={m}>
                      {methodLabel[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="amount">Montant envoyé (XOF)</Label>
                <Input
                  id="amount"
                  type="number"
                  inputMode="numeric"
                  min={plan?.price_xof ?? 0}
                  step={1}
                  placeholder={plan ? String(plan.price_xof) : ""}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="reference">Référence de la transaction</Label>
                <Input
                  id="reference"
                  required
                  minLength={3}
                  maxLength={80}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="proof">Preuve (capture d'écran ou PDF, facultatif)</Label>
                <Input
                  id="proof"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>
            <Button type="submit" disabled={send.isPending} className="justify-self-start">
              {send.isPending ? "Envoi…" : "Déclarer le paiement"}
            </Button>
          </div>
        </form>
      )}

      <h2 className="mb-3 font-semibold">Mes paiements</h2>
      {payments.length === 0 ? (
        <EmptyState title="Aucun paiement déclaré" />
      ) : (
        <div className="grid gap-2">
          {payments.map((p) => (
            <div
              key={p.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {formatXOF(p.amount_xof)} · {p.plans?.name}
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {methodLabel[p.method]} · Réf. {p.reference} ·{" "}
                  {formatDate(p.created_at, shop.timezone)}
                </p>
                {p.status === "rejected" && p.decision_note && (
                  <p className="text-sm text-destructive">Motif : {p.decision_note}</p>
                )}
              </div>
              <Badge variant={p.status === "rejected" ? "destructive" : "secondary"}>
                {paymentStatusLabel[p.status]}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
