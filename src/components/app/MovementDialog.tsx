import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyStockOperation, formatQty, KIND_LABELS, newStockOperation, previewMovement, productsQuery, unitLabel, type MovementKind, type Product, type StockOperation } from "@/lib/inventory";

type ManualKind = Exclude<MovementKind, "initial" | "sale">;
const HINTS: Record<ManualKind, string> = {
  entry: "Quantité reçue (achat, réception).",
  exit: "Quantité retirée (perte, casse, usage interne).",
  adjustment: "Correction signée : ex. -2 ou 3.",
  inventory: "Quantité réellement comptée en rayon.",
};

export function MovementDialog({ products, open, onOpenChange, initialProductId, initialKind = "entry" }: { products: Product[]; open: boolean; onOpenChange: (o: boolean) => void; initialProductId?: string | undefined; initialKind?: ManualKind }) {
  const qc = useQueryClient();
  const [productId, setProductId] = useState(initialProductId ?? "");
  const [kind, setKind] = useState<ManualKind>(initialKind);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  // Keep one operation id per attempt so a retry after a network error is not counted twice.
  const pending = useRef<StockOperation | null>(null);
  const product = products.find((p) => p.id === productId);
  const n = Number(qty.replace(",", "."));
  const after = product && qty !== "" ? previewMovement(kind, Number(product.quantity), n) : null;

  const save = useMutation({
    mutationFn: async () => {
      if (!product) throw new Error("Choisissez un produit.");
      if (!pending.current && after === null) throw new Error("Quantité invalide pour ce mouvement.");
      const op = pending.current ?? newStockOperation({ productId: product.id, kind, quantity: n, reason: reason.trim() || undefined });
      pending.current = op;
      return applyStockOperation(op);
    },
    onSuccess: (r) => {
      if (r.queued && product && after !== null) {
        qc.setQueryData<Product[]>(productsQuery.queryKey, (current) =>
          current?.map((item) => item.id === product.id ? { ...item, quantity: after } : item),
        );
        toast.info("Mouvement enregistré hors ligne. Il sera synchronisé au retour du réseau.");
      } else {
        toast.success(`Mouvement enregistré. Nouveau stock : ${formatQty(r.quantity_after)}`);
      }
      pending.current = null; setQty(""); setReason(""); onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["inventory"] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Mouvement de stock</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <fieldset disabled={save.isPending || pending.current !== null} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="mp">Produit</Label>
            <select id="mp" className="h-10 rounded-md border bg-background px-3 text-sm" value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">Choisir…</option>
              {products.filter((p) => !p.is_archived).map((p) => <option key={p.id} value={p.id}>{p.name} ({formatQty(p.quantity)} {unitLabel(p.unit)})</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Type</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(HINTS) as ManualKind[]).map((k) => (
                <Button key={k} type="button" variant={kind === k ? "default" : "outline"} size="sm" onClick={() => setKind(k)}>{KIND_LABELS[k]}</Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{HINTS[kind]}</p>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="mq">{kind === "inventory" ? "Quantité comptée" : "Quantité"}</Label><Input id="mq" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="mr">Motif (facultatif)</Label><Input id="mr" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          {product && qty !== "" && (
            <p className="rounded-lg bg-muted p-3 text-sm">
              {after === null ? "Quantité invalide ou stock insuffisant." : `Stock actuel ${formatQty(product.quantity)} → ${formatQty(after)} ${unitLabel(product.unit)}`}
            </p>
          )}
          </fieldset>
          <DialogFooter><Button type="submit" disabled={save.isPending || (after === null && !pending.current)}>{pending.current && !save.isPending ? "Réessayer" : "Enregistrer"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
