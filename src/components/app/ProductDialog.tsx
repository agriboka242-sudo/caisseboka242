import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { UNITS, dbMessage, type Category, type Product } from "@/lib/inventory";

export function ProductDialog({ product, categories, shopId, onClose }: { product: Product | null; categories: Category[]; shopId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ name: product?.name ?? "", sku: product?.sku ?? "", barcode: product?.barcode ?? "", category: product?.category_id ?? "", purchase: String(product?.purchase_price_xof ?? 0), sale: String(product?.sale_price_xof ?? 0), quantity: "0", threshold: String(product?.alert_threshold ?? 0), unit: product?.unit ?? "piece" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [id] = useState(() => product?.id ?? crypto.randomUUID());
  const field = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const save = useMutation({
    mutationFn: async () => {
      const purchase = Number(form.purchase), sale = Number(form.sale), threshold = Number(form.threshold.replace(",", ".")), quantity = Number(form.quantity.replace(",", "."));
      if (!form.name.trim() || !Number.isInteger(purchase) || purchase < 0 || !Number.isInteger(sale) || sale < 0 || !Number.isFinite(threshold) || threshold < 0 || !Number.isFinite(quantity) || quantity < 0) throw new Error("Vérifiez le nom, les prix et les quantités.");
      let path = removePhoto ? null : product?.photo_path ?? null;
      let uploaded: string | null = null;
      if (photo) {
        if (photo.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(photo.type)) throw new Error("Photo JPEG, PNG ou WebP de 5 Mo maximum.");
        const ext = photo.type === "image/jpeg" ? "jpg" : photo.type === "image/png" ? "png" : "webp";
        uploaded = `${shopId}/${id}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage.from("product-photos").upload(uploaded, photo);
        if (error) throw new Error("Envoi de la photo impossible.");
        path = uploaded;
      }
      const values = { name: form.name.trim(), sku: form.sku.trim() || null, barcode: form.barcode.trim() || null, category_id: form.category || null, purchase_price_xof: purchase, sale_price_xof: sale, alert_threshold: threshold, unit: form.unit, photo_path: path };
      const result = product
        ? await supabase.from("products").update(values).eq("id", id).eq("shop_id", shopId).select("id").single()
        : await supabase.from("products").upsert({ ...values, id, shop_id: shopId, quantity }, { onConflict: "id", ignoreDuplicates: true });
      if (result.error) {
        if (uploaded) await supabase.storage.from("product-photos").remove([uploaded]);
        throw new Error(dbMessage(result.error.message, "Enregistrement impossible."));
      }
      if (product?.photo_path && product.photo_path !== path) await supabase.storage.from("product-photos").remove([product.photo_path]);
    },
    onSuccess: () => { toast.success(product ? "Produit modifié." : "Produit créé."); onClose(); },
    onError: (e) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["inventory"] }),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); save.mutate(); };
  return <Dialog open onOpenChange={(open) => { if (!open && !save.isPending) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>{product ? "Modifier le produit" : "Nouveau produit"}</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="grid gap-4">
        <div className="grid gap-1.5"><Label htmlFor="product-name">Nom</Label><Input id="product-name" required maxLength={120} value={form.name} onChange={(e) => field("name", e.target.value)} /></div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5"><Label htmlFor="product-sku">SKU</Label><Input id="product-sku" maxLength={64} value={form.sku} onChange={(e) => field("sku", e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="product-barcode">Code-barres</Label><Input id="product-barcode" maxLength={64} value={form.barcode} onChange={(e) => field("barcode", e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="product-category">Catégorie</Label><select id="product-category" className="h-10 rounded-md border bg-background px-3 text-sm" value={form.category} onChange={(e) => field("category", e.target.value)}><option value="">Sans catégorie</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div className="grid gap-1.5"><Label htmlFor="product-unit">Unité</Label><select id="product-unit" className="h-10 rounded-md border bg-background px-3 text-sm" value={form.unit} onChange={(e) => field("unit", e.target.value)}>{UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select></div>
          <div className="grid gap-1.5"><Label htmlFor="product-purchase">Prix d'achat (XOF)</Label><Input id="product-purchase" type="number" min="0" step="1" required value={form.purchase} onChange={(e) => field("purchase", e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="product-sale">Prix de vente (XOF)</Label><Input id="product-sale" type="number" min="0" step="1" required value={form.sale} onChange={(e) => field("sale", e.target.value)} /></div>
          {!product && <div className="grid gap-1.5"><Label htmlFor="product-quantity">Quantité initiale</Label><Input id="product-quantity" type="number" min="0" step="0.001" required value={form.quantity} onChange={(e) => field("quantity", e.target.value)} /></div>}
          <div className="grid gap-1.5"><Label htmlFor="product-threshold">Seuil d'alerte</Label><Input id="product-threshold" type="number" min="0" step="0.001" required value={form.threshold} onChange={(e) => field("threshold", e.target.value)} /></div>
        </div>
        <div className="grid gap-1.5"><Label htmlFor="product-photo">Photo</Label><Input id="product-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); setRemovePhoto(false); }} />{product?.photo_path && <Button type="button" variant="ghost" size="sm" onClick={() => { setRemovePhoto(!removePhoto); setPhoto(null); }}>{removePhoto ? "Conserver la photo" : "Retirer la photo actuelle"}</Button>}</div>
        <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Annuler</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? "Enregistrement…" : "Enregistrer"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
