import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const db = () => supabaseAdmin as unknown as SupabaseClient;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function config() {
  const key = process.env.SASPAY_API_KEY;
  if (!key || !/^sk_(test|live)_/.test(key)) throw new Error("SasPay n’est pas configuré.");
  return { key, base: key.startsWith("sk_test_") ? "https://sandbox-api.saspay.me/api/v1" : "https://api.saspay.me/api/v1" };
}
let retryAfter = 0;
async function call(path: string, body?: unknown, idempotency?: string) {
  if (Date.now() < retryAfter) throw new Error("Limite SasPay atteinte. Patientez avant de réessayer.");
  const { key, base } = config();
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...(idempotency ? { "Idempotency-Key": idempotency } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 429) {
    const header = response.headers.get("Retry-After");
    const seconds = header ? Number(header) : NaN;
    const delay = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : header && Number.isFinite(Date.parse(header)) ? Math.max(0, Date.parse(header) - Date.now()) : 30000;
    retryAfter = Date.now() + Math.max(1000, Math.min(delay, 3600000));
    throw new Error("Limite SasPay atteinte. Patientez avant de réessayer.");
  }
  if (!response.ok) {
    const messages: Record<number, string> = { 401: "Clé SasPay invalide.", 403: "Accès SasPay refusé.", 404: "Paiement introuvable.", 409: "Conflit de paiement.", 422: "Informations ou réseau refusés par SasPay.", 429: "Trop de demandes. Réessayez plus tard." };
    throw new Error(messages[response.status] ?? "SasPay est momentanément indisponible.");
  }
  const json = await response.json();
  return json.data ?? json;
}

export async function networks() {
  const countries = await call("/countries/");
  const country = countries.find((c: { iso_code: string }) => c.iso_code === "CI");
  if (!country) throw new Error("Pays indisponible.");
  const result: { code: string; name: string; method: string }[] = [];
  for (let page = 1; page <= 50; page++) {
    const data = await call(`/networks/?page=${page}&page_size=100`);
    for (const n of data.results ?? []) {
      if (n.country !== country.id || !n.is_active) continue;
      const name = String(n.name).toLowerCase();
      const method = name.includes("orange") ? "orange_money" : name.includes("mtn") ? "mtn_momo" : name.includes("moov") ? "moov_money" : name.includes("wave") ? "wave" : null;
      if (method) result.push({ code: n.code, name: n.name, method });
    }
    if (!data.next) break;
  }
  return result;
}

export async function startPayment(userId: string, input: { id: string; shopId: string; planId: string; network: string; email: string; first: string; last: string; phone: string; otp?: string }) {
  config();
  const network = (await networks()).find(n => n.code === input.network);
  if (!network) throw new Error("Réseau indisponible.");
  if (![input.id, input.shopId, input.planId].every(x => uuid.test(x))) throw new Error("Identifiant invalide.");
  const client = db();
  const [{ data: shop }, { data: plan }] = await Promise.all([
    client.from("shops").select("id,owner_id").eq("id", input.shopId).maybeSingle(),
    client.from("plans").select("id,price_xof,duration_days,name").eq("id", input.planId).eq("is_active", true).maybeSingle(),
  ]);
  if (!shop || shop.owner_id !== userId || !plan) throw new Error("Boutique ou forfait inaccessible.");
  const payload = { amount: `${plan.price_xof}.00`, currency: "XOF", country: "CI", fee_charge_mode: "ADD_ON", description: "Abonnement " + plan.name,
    customer: { email: input.email, first_name: input.first, last_name: input.last, phone: input.phone }, network: input.network, ...(input.otp ? { otp: input.otp } : {}) };
  const hash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const environment = config().key.startsWith("sk_test_") ? "test" : "live";
  const row = { id: input.id, shop_id: shop.id, owner_id: userId, plan_id: plan.id, amount_xof: plan.price_xof, duration_days: plan.duration_days, method: network.method, request_hash: hash, environment };
  const { error: insertError } = await client.from("saspay_intents").insert(row);
  if (insertError && insertError.code !== "23505") throw new Error("Impossible de préparer le paiement.");
  const { data: intent } = await client.from("saspay_intents").select("*").eq("id", input.id).maybeSingle();
  if (!intent || intent.owner_id !== userId || intent.shop_id !== shop.id || intent.plan_id !== plan.id || intent.method !== network.method || intent.request_hash !== hash || intent.environment !== environment) throw new Error("Cette demande de paiement ne correspond pas.");
  const result = await call("/payments/softpay/", payload, input.id);
  if (!uuid.test(result.id ?? "")) throw new Error("Réponse SasPay invalide.");
  const { error } = await client.from("saspay_intents").update({ provider_id: result.id }).eq("id", input.id).or(`provider_id.is.null,provider_id.eq.${result.id}`);
  if (error) throw new Error("Impossible d’enregistrer la référence.");
  let checkout: string | null = null;
  if (result.checkout_url) {
    const url = new URL(result.checkout_url);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Lien de paiement invalide.");
    checkout = url.href;
  }
  return { id: input.id, checkout };
}

export async function verifyIntent(id: string, userId?: string, providerId?: string) {
  if (!uuid.test(id)) throw new Error("Paiement invalide.");
  const client = db();
  const { data: i } = await client.from("saspay_intents").select("*").eq("id", id).maybeSingle();
  if (!i || (userId && i.owner_id !== userId) || (providerId && i.provider_id !== providerId) || !i.provider_id) throw new Error("Paiement inaccessible.");
  if (i.environment !== (config().key.startsWith("sk_test_") ? "test" : "live")) throw new Error("Environnement de paiement différent.");
  if (i.payment_id) return { success: true };
  const result = await call(`/payments/${i.provider_id}/verify/`);
  if (result.status !== "SUCCESS") return { success: false };
  if (result.id !== i.provider_id || result.currency !== "XOF" || result.requested_amount !== `${i.amount_xof}.00` || result.transaction_type !== "PAIEMENT" || result.flow_direction !== "INBOUND") throw new Error("Montant ou paiement non conforme.");
  if (i.environment === "test") return { success: true, simulated: true };
  const { error } = await client.rpc("complete_saspay_intent", { p_id: id, p_provider_id: i.provider_id });
  if (error) throw new Error("Activation impossible pour le moment.");
  return { success: true };
}

export async function webhook(request: Request) {
  const secret = process.env.SASPAY_WEBHOOK_SECRET;
  const timestamp = request.headers.get("X-Webhook-Timestamp") ?? "";
  const signature = request.headers.get("X-Webhook-Signature") ?? "";
  if (!secret || !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 || !/^[0-9a-f]{64}$/.test(signature)) return new Response(null, { status: 403 });
  const raw = Buffer.from(await request.arrayBuffer());
  const expected = createHmac("sha256", secret).update(timestamp + ".").update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) return new Response(null, { status: 403 });
  try {
    const event = JSON.parse(raw.toString("utf8"));
    if (event.event === "transaction.success" && uuid.test(event.data?.id ?? "")) {
      const { data, error } = await db().from("saspay_intents").select("id").eq("provider_id", event.data.id).maybeSingle();
      if (error) return new Response(null, { status: 503 });
      if (data) await verifyIntent(data.id, undefined, event.data.id);
    }
    return new Response(null, { status: 200 });
  } catch { return new Response(null, { status: 503 }); }
}
