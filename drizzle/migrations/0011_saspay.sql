-- Server-only payment intents. Never expose this table to browser clients.
CREATE TABLE public.saspay_intents (
  id uuid PRIMARY KEY,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  plan_id uuid NOT NULL REFERENCES public.plans(id),
  amount_xof integer NOT NULL CHECK (amount_xof > 0),
  duration_days integer NOT NULL CHECK (duration_days BETWEEN 1 AND 366),
  method public.payment_method NOT NULL,
  request_hash text NOT NULL,
  environment text NOT NULL CHECK (environment IN ('test','live')),
  provider_id uuid UNIQUE,
  payment_id uuid UNIQUE REFERENCES public.payments(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.saspay_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saspay_intents FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.saspay_intents TO service_role;

-- Called only by the backend after checking the provider response.
CREATE FUNCTION public.complete_saspay_intent(p_id uuid, p_provider_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE i public.saspay_intents; s public.shops; payment uuid; ending timestamptz;
BEGIN
  SELECT * INTO i FROM public.saspay_intents WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR i.provider_id IS DISTINCT FROM p_provider_id THEN RAISE EXCEPTION 'Invalid intent'; END IF;
  IF i.payment_id IS NOT NULL THEN RETURN i.payment_id; END IF;
  SELECT * INTO s FROM public.shops WHERE id = i.shop_id FOR UPDATE;
  IF NOT FOUND OR s.owner_id <> i.owner_id THEN RAISE EXCEPTION 'Invalid owner'; END IF;
  INSERT INTO public.payments(shop_id, plan_id, amount_xof, method, reference, status, submitted_by, decided_at)
    VALUES (i.shop_id, i.plan_id, i.amount_xof, i.method, p_provider_id::text, 'approved', i.owner_id, now())
    RETURNING id INTO payment;
  ending := greatest(now(), coalesce(s.current_period_end, now())) + make_interval(days => i.duration_days);
  UPDATE public.shops SET subscription_status = 'active', plan_id = i.plan_id, current_period_end = ending WHERE id = i.shop_id;
  UPDATE public.saspay_intents SET payment_id = payment WHERE id = i.id;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
    VALUES (i.owner_id, 'saspay_approved', 'payments', payment, jsonb_build_object('provider_id', p_provider_id, 'period_end', ending));
  RETURN payment;
END $$;
REVOKE ALL ON FUNCTION public.complete_saspay_intent(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_saspay_intent(uuid, uuid) TO service_role;
