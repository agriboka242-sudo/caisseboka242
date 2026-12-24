import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listSasPayNetworks, startSasPay, verifySasPay } from "@/lib/saspay.functions";
import { formatXOF } from "@/lib/account";

type Plan = { id: string; name: string; price_xof: number };
export function SasPayCheckout({ shopId, plans }: { shopId: string; plans: Plan[] }) {
  const qc = useQueryClient();
  const storageKey = `saspay-intent:${shopId}`;
  const [networks, setNetworks] = useState<{ code: string; name: string }[]>([]);
  const [plan, setPlan] = useState(plans[0]?.id ?? "");
  const [network, setNetwork] = useState("");
  const [form, setForm] = useState({ first: "", last: "", email: "", phone: "", otp: "" });
  const [intent, setIntent] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => { setIntent(sessionStorage.getItem(storageKey) ?? ""); }, [storageKey]);
  async function load() {
    setOpen(true); setBusy(true);
    try { const list = await listSasPayNetworks(); setNetworks(list); setNetwork(list[0]?.code ?? ""); if (!list.length) setMessage("Aucun réseau disponible."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "SasPay indisponible."); }
    finally { setBusy(false); }
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const id = intent || crypto.randomUUID();
    setIntent(id); sessionStorage.setItem(storageKey, id);
    try {
      const r = await startSasPay({ data: { id, shopId, planId: plan, network, ...form, otp: form.otp || undefined } });
      setMessage("Paiement initié. Vérifiez son statut après validation.");
      if (r.checkout) window.location.assign(r.checkout);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Paiement impossible."); }
    finally { setBusy(false); }
  }
  async function verify() {
    setBusy(true);
    try {
      const r = await verifySasPay({ data: { id: intent } });
      if (r.success) {
        sessionStorage.removeItem(storageKey); setIntent(""); setMessage("simulated" in r && r.simulated ? "Test réussi. Aucun abonnement activé." : "Abonnement activé.");
        await qc.invalidateQueries();
      } else setMessage("Paiement non confirmé. Réessayez après validation.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Vérification impossible."); }
    finally { setBusy(false); }
  }
  return <section className="mb-6 rounded-2xl border bg-card p-5">
    <h2 className="font-semibold">Paiement automatique avec SasPay</h2>
    {!open ? <Button className="mt-3" onClick={load}>Payer avec SasPay</Button> : <>
      {intent ? <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={verify}>Vérifier le paiement</Button>
        <Button variant="outline" disabled={busy} onClick={() => { setOpen(false); }}>Fermer</Button>
      </div> : null}
      <form onSubmit={submit} className="mt-4 grid gap-3">
        <Label htmlFor="sp-plan">Forfait</Label>
        <select id="sp-plan" className="rounded-md border bg-background p-2" value={plan} onChange={e => setPlan(e.target.value)} required>
          {plans.map(p => <option key={p.id} value={p.id}>{p.name} · {formatXOF(p.price_xof)}</option>)}
        </select>
        <Label htmlFor="sp-network">Réseau</Label>
        <select id="sp-network" className="rounded-md border bg-background p-2" value={network} onChange={e => setNetwork(e.target.value)} required>
          {networks.map(n => <option key={n.code} value={n.code}>{n.name}</option>)}
        </select>
        {([['first','Prénom'],['last','Nom'],['email','E-mail'],['phone','Téléphone (+225 et 10 chiffres)'],['otp','Code préalable si requis']] as const).map(([key,label]) => <div key={key} className="grid gap-1">
          <Label htmlFor={`sp-${key}`}>{label}</Label>
          <Input id={`sp-${key}`} type={key === 'email' ? 'email' : 'text'} required={key !== 'otp'} autoComplete={key === 'otp' ? 'off' : undefined} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />
        </div>)}
        <Button type="submit" disabled={busy || !network || !plan}>{intent ? 'Réessayer la même demande' : 'Initier le paiement'}</Button>
      </form>
    </>}
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </section>;
}
