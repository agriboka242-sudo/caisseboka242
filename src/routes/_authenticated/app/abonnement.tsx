import { useState, type FormEvent } from "react";
import { SasPayCheckout } from "@/components/app/SasPayCheckout";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check, Clock, CreditCard, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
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
    privatePageHead(
      "Abonnement — CaisseAfricaPOS",
      "Payez votre forfait CaisseAfricaPOS par mobile money.",
    ),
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
  const [amount, setAmount] = useState(plans[0] ? String(plans[0].price_xof) : "");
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
      setAmount(plan ? String(plan.price_xof) : "");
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

      <SasPayCheckout shopId={shop.id} plans={plans} />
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
        <Card className="mb-6 border-success/40">
          <CardContent className="grid grid-cols-[auto_minmax(0,1fr)] gap-4 p-5">
            <div className="flex size-10 items-center justify-center rounded-full bg-success/10">
              <Clock className="size-5 text-success" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">Paiement en attente de vérification</p>
                <Badge variant="secondary">En cours</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {formatXOF(pending.amount_xof)} · {pending.plans?.name} ·{" "}
                {methodLabel[pending.method]} · Réf.{" "}
                <span className="font-mono">{pending.reference}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Déclaré le {formatDate(pending.created_at, shop.timezone)}. Votre abonnement sera
                activé après validation.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : plans.length === 0 ? (
        <div className="mb-6">
          <EmptyState
            icon={<CreditCard className="size-6" />}
            title="Aucun forfait disponible pour le moment"
            description="Les forfaits seront affichés ici dès leur publication."
          />
        </div>
      ) : (
        <form onSubmit={submit} className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  1
                </span>
                <div>
                  <CardTitle>Choisissez votre forfait</CardTitle>
                  <CardDescription>Sélectionnez la durée adaptée à votre boutique.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <RadioGroup
                value={planId}
                onValueChange={(id) => {
                  setPlanId(id);
                  const selected = plans.find((p) => p.id === id);
                  setAmount(selected ? String(selected.price_xof) : "");
                }}
                className="gap-3 sm:grid-cols-2"
              >
                {plans.map((p) => (
                  <label
                    key={p.id}
                    className={`relative cursor-pointer rounded-xl border p-4 transition-colors ${p.id === planId ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/50"}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="block font-semibold">{p.name}</span>
                        <span className="mt-1 block text-xl font-bold">
                          {formatXOF(p.price_xof)}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {p.duration_days} jours d'accès
                        </span>
                      </div>
                      <RadioGroupItem value={p.id} aria-label={p.name} />
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </CardContent>
          </Card>

          <Card className="lg:row-span-2 lg:h-fit">
            <CardHeader>
              <CardTitle>Récapitulatif</CardTitle>
              <CardDescription>Votre commande d'abonnement</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium">{plan?.name ?? "Forfait"}</p>
                  <p className="text-sm text-muted-foreground">
                    {plan ? `${plan.duration_days} jours` : "Sélectionnez un forfait"}
                  </p>
                </div>
                <p className="font-bold">{plan ? formatXOF(plan.price_xof) : "—"}</p>
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Moyen</span>
                <span className="text-sm font-medium">{methodLabel[method]}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Validation</span>
                <span className="text-sm font-medium">Sous 24 h</span>
              </div>
              <Button type="submit" disabled={send.isPending} className="mt-2 w-full">
                {send.isPending ? "Envoi…" : "Confirmer le paiement"}
              </Button>
              <p className="flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                Votre déclaration sera vérifiée avant l'activation.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                  2
                </span>
                <div>
                  <CardTitle>Payer et déclarer</CardTitle>
                  <CardDescription>
                    Effectuez le transfert puis renseignez les détails.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="rounded-xl border bg-muted/40 p-4">
                <p className="mb-2 text-sm font-semibold">Instructions de paiement</p>
                {info?.payment_instructions ? (
                  <p className="whitespace-pre-line text-sm">{info.payment_instructions}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Les instructions ne sont pas encore disponibles. Contactez l'équipe avant
                    d'envoyer de l'argent.
                  </p>
                )}
                {(info?.support_phone || info?.support_email) && (
                  <p className="mt-3 border-t pt-3 text-sm text-muted-foreground">
                    Assistance :{" "}
                    {[info.support_phone, info.support_email].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label>Moyen de paiement</Label>
                  <RadioGroup
                    value={method}
                    onValueChange={(value) => setMethod(value as PaymentMethod)}
                    className="grid grid-cols-2 sm:grid-cols-4"
                  >
                    {mobileMethods.map((m) => (
                      <label
                        key={m}
                        className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm transition-colors ${method === m ? "border-primary bg-primary/5" : "hover:border-primary/50"}`}
                      >
                        <RadioGroupItem value={m} aria-label={methodLabel[m]} />
                        <span className="font-medium">{methodLabel[m]}</span>
                      </label>
                    ))}
                  </RadioGroup>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="amount">Montant envoyé (XOF)</Label>
                  <Input
                    id="amount"
                    type="number"
                    inputMode="numeric"
                    min={plan?.price_xof ?? 0}
                    step={1}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="reference">Référence de transaction</Label>
                  <Input
                    id="reference"
                    required
                    minLength={3}
                    maxLength={80}
                    placeholder="Ex. TX-123456"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
                <div className="grid gap-1.5 sm:col-span-2">
                  <Label htmlFor="proof">Preuve de paiement (optionnelle)</Label>
                  <label
                    htmlFor="proof"
                    className="flex min-h-20 cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3 hover:border-primary/50"
                  >
                    <div className="flex size-9 items-center justify-center rounded-full bg-muted">
                      {proof ? (
                        <Check className="size-4 text-success" />
                      ) : (
                        <Upload className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {proof?.name ?? "Ajouter une capture ou un PDF"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        JPG, PNG, WebP ou PDF · 5 Mo maximum
                      </p>
                    </div>
                  </label>
                  <Input
                    id="proof"
                    className="sr-only"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Historique des paiements</CardTitle>
          <CardDescription>{payments.length} déclaration(s)</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <EmptyState title="Aucun paiement déclaré" />
          ) : (
            <div className="grid gap-2">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-4"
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
        </CardContent>
      </Card>
    </>
  );
}
