import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ImageIcon, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, PageHeader } from "@/components/app/States";
import { accountQueryOptions, formatXOF } from "@/lib/account";
import { formatQty, photoUrl, productsQuery, unitLabel, type Product } from "@/lib/inventory";
import {
  applySaleOperation,
  cartTotal,
  changeDue,
  lineTotal,
  newSaleOperation,
  overStockLine,
  PAYMENT_LABELS,
  type CartLine,
  type PaymentMethod,
  type SaleOperation,
} from "@/lib/sales";
import { privatePageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/app/caisse")({
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQuery),
  head: () =>
    privatePageHead("Caisse — CaisseAfricaPOS", "Enregistrez une vente et encaissez votre client."),
  component: Checkout,
});

function ProductPhoto({ product }: { product: Product }) {
  const { data } = useQuery({
    queryKey: ["inventory", "photo", product.photo_path],
    queryFn: () => photoUrl(product.photo_path),
    enabled: Boolean(product.photo_path),
    staleTime: 45 * 60 * 1000,
  });

  return (
    <div className="mb-3 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-muted">
      {data ? (
        <img src={data} alt={product.name} className="size-full object-cover" />
      ) : (
        <ImageIcon aria-hidden="true" className="size-8 text-muted-foreground/60" />
      )}
    </div>
  );
}

function Checkout() {
  const { data: all } = useSuspenseQuery(productsQuery);
  const { data: account } = useSuspenseQuery(accountQueryOptions());
  const qc = useQueryClient();
  const products = all.filter((p) => !p.is_archived);
  const [term, setTerm] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [method, setMethod] = useState<PaymentMethod>("especes");
  const [received, setReceived] = useState("");
  // One sale id per attempt: a retry after a network error sends the same sale, never a second one.
  const pending = useRef<SaleOperation | null>(null);

  const total = cartTotal(cart, products);
  const receivedN = Number(received);
  const change = method === "especes" && received !== "" ? changeDue(total, receivedN) : null;
  const over = overStockLine(cart, products);
  const locked = pending.current !== null;
  const canPay =
    cart.length > 0 &&
    !over &&
    cart.every((l) => l.quantity > 0) &&
    (method !== "especes" || change !== null);

  const setQty = (id: string, quantity: number) =>
    setCart((c) => c.map((l) => (l.productId === id ? { ...l, quantity } : l)));
  const add = (id: string) =>
    setCart((c) =>
      c.some((l) => l.productId === id)
        ? c.map((l) => (l.productId === id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...c, { productId: id, quantity: 1 }],
    );

  const pay = useMutation({
    mutationFn: async () => {
      const op =
        pending.current ??
        newSaleOperation({
          lines: cart,
          unitPrices: Object.fromEntries(
            cart.map((line) => [
              line.productId,
              products.find((product) => product.id === line.productId)?.sale_price_xof ?? 0,
            ]),
          ),
          paymentMethod: method,
          amountReceived: method === "especes" ? receivedN : null,
        });
      pending.current = op;
      if (!account) throw new Error("Compte indisponible. Connectez-vous avant d’encaisser.");
      return applySaleOperation(op, account.userId);
    },
    onSuccess: (r) => {
      if (r.queued) {
        qc.setQueryData<Product[]>(productsQuery.queryKey, (current) =>
          current?.map((product) => {
            const line = cart.find((item) => item.productId === product.id);
            return line ? { ...product, quantity: Number(product.quantity) - line.quantity } : product;
          }),
        );
        toast.info("Vente enregistrée hors ligne. Elle sera synchronisée au retour du réseau.");
      } else {
        toast.success(
          `Vente enregistrée : ${formatXOF(r.total_xof)}${change !== null ? ` · Monnaie à rendre : ${formatXOF(change)}` : ""}`,
        );
      }
      pending.current = null;
      setCart([]);
      setReceived("");
    },
    onError: (e) => {
      // A clear refusal from the shop rules ends the attempt; an unknown failure keeps the same sale for a safe retry.
      if (e.message !== "Vente refusée. Réessayez." && navigator.onLine) pending.current = null;
      toast.error(e.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["sales"] });
    },
  });

  const shown = products.filter((p) =>
    [p.name, p.sku, p.barcode].some((v) => v?.toLowerCase().includes(term.toLowerCase())),
  );
  return (
    <>
      <PageHeader
        title="Caisse"
        description="Ajoutez les produits, puis encaissez."
        actions={
          <Button variant="outline" asChild>
            <Link to="/app/ventes">Voir les ventes</Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section>
          <Input
            aria-label="Rechercher un produit"
            placeholder="Nom, SKU ou code-barres"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="mb-4"
          />
          {products.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="size-6" />}
              title="Aucun produit à vendre"
              description="Ajoutez d'abord des produits à votre catalogue."
              action={
                <Button asChild>
                  <Link to="/app/produits" search={{ q: "", category: "", archived: false }}>
                    Ajouter un produit
                  </Link>
                </Button>
              }
            />
          ) : shown.length === 0 ? (
            <EmptyState title="Aucun résultat" />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {shown.map((p) => {
                const out = Number(p.quantity) <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out || locked}
                    onClick={() => add(p.id)}
                    className="rounded-xl border bg-card p-4 text-left transition-colors hover:border-success disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ProductPhoto product={p} />
                    <p className="line-clamp-2 font-medium">{p.name}</p>
                    <p className="mt-2 font-bold">{formatXOF(p.sale_price_xof)}</p>
                    <p className="text-xs text-muted-foreground">
                      {out ? "Rupture" : `${formatQty(p.quantity)} ${unitLabel(p.unit)} en stock`}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
        <aside className="h-fit rounded-2xl border bg-card p-5">
          <h2 className="mb-3 font-semibold">Panier</h2>
          {cart.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Touchez un produit pour l'ajouter.
            </p>
          ) : (
            <ul className="divide-y">
              {cart.map((l) => {
                const p = products.find((x) => x.id === l.productId);
                if (!p) return null;
                const tooMany = l.quantity > Number(p.quantity);
                return (
                  <li key={l.productId} className="py-3">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <p className="text-sm font-semibold tabular-nums">
                        {formatXOF(lineTotal(l.quantity, p.sale_price_xof))}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8"
                        disabled={locked}
                        aria-label={`Retirer un ${p.name}`}
                        onClick={() =>
                          l.quantity > 1
                            ? setQty(l.productId, Math.round((l.quantity - 1) * 1000) / 1000)
                            : setCart((c) => c.filter((x) => x.productId !== l.productId))
                        }
                      >
                        <Minus className="size-3" />
                      </Button>
                      <Input
                        aria-label={`Quantité ${p.name}`}
                        inputMode="decimal"
                        disabled={locked}
                        className="h-8 w-20 text-center"
                        value={String(l.quantity)}
                        onChange={(e) => {
                          const n = Number(e.target.value.replace(",", "."));
                          if (Number.isFinite(n) && n >= 0)
                            setQty(l.productId, Math.round(n * 1000) / 1000);
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8"
                        disabled={locked}
                        aria-label={`Ajouter un ${p.name}`}
                        onClick={() => add(l.productId)}
                      >
                        <Plus className="size-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="ml-auto size-8"
                        disabled={locked}
                        aria-label={`Supprimer ${p.name}`}
                        onClick={() => setCart((c) => c.filter((x) => x.productId !== l.productId))}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                    {tooMany && (
                      <p className="mt-1 text-xs text-destructive">
                        Stock disponible : {formatQty(p.quantity)}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 grid grid-cols-[1fr_auto] items-baseline border-t pt-4">
            <span className="text-sm text-muted-foreground">Total</span>
            <span className="text-2xl font-bold tabular-nums">{formatXOF(total)}</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((m) => (
              <Button
                key={m}
                type="button"
                disabled={locked}
                variant={method === m ? "default" : "outline"}
                onClick={() => setMethod(m)}
              >
                {PAYMENT_LABELS[m]}
              </Button>
            ))}
          </div>
          {method === "especes" ? (
            <div className="mt-4 grid gap-1.5">
              <Label htmlFor="received">Montant reçu (XOF)</Label>
              <Input
                id="received"
                inputMode="numeric"
                disabled={locked}
                value={received}
                onChange={(e) => setReceived(e.target.value.replace(/\D/g, ""))}
              />
              {received !== "" && (
                <p className="text-sm">
                  {change === null ? (
                    <span className="text-destructive">Montant insuffisant.</span>
                  ) : (
                    <>
                      Monnaie à rendre : <strong>{formatXOF(change)}</strong>
                    </>
                  )}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">
              Vérifiez que le paiement est bien arrivé sur votre téléphone avant d'encaisser.
            </p>
          )}
          <Button
            className="mt-5 w-full"
            size="lg"
            disabled={pay.isPending || (!locked && !canPay)}
            onClick={() => pay.mutate()}
          >
            {pay.isPending
              ? "Enregistrement…"
              : locked
                ? "Réessayer l'enregistrement"
                : "Encaisser"}
          </Button>
        </aside>
      </div>
    </>
  );
}
