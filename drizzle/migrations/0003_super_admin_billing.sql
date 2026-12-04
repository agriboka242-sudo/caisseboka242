CREATE TYPE public.payment_method AS ENUM ('orange_money','mtn_momo','moov_money','wave','virement','especes');
CREATE TYPE public.payment_status AS ENUM ('pending','approved','rejected');

CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 60),
  price_xof integer NOT NULL CHECK (price_xof > 0),
  duration_days integer NOT NULL DEFAULT 30 CHECK (duration_days BETWEEN 1 AND 366),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.plans TO authenticated;
GRANT ALL ON public.plans TO service_role;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read plans" ON public.plans FOR SELECT TO authenticated
  USING (is_active OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin')));
CREATE POLICY "Admin inserts plans" ON public.plans FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')));
CREATE POLICY "Admin updates plans" ON public.plans FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')));
CREATE TRIGGER plans_touch BEFORE UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.shops ADD COLUMN plan_id uuid REFERENCES public.plans(id);
ALTER TABLE public.shops ADD COLUMN current_period_end timestamptz;
CREATE INDEX shops_plan_id_idx ON public.shops(plan_id);

CREATE OR REPLACE FUNCTION public.protect_shop_billing()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user = 'authenticated' AND (new.subscription_status IS DISTINCT FROM old.subscription_status
     OR new.trial_ends_at IS DISTINCT FROM old.trial_ends_at OR new.owner_id IS DISTINCT FROM old.owner_id
     OR new.plan_id IS DISTINCT FROM old.plan_id OR new.current_period_end IS DISTINCT FROM old.current_period_end) THEN
    RAISE EXCEPTION 'Modification non autorisée';
  END IF;
  new.updated_at := now();
  RETURN new;
END $$;

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id),
  amount_xof integer NOT NULL CHECK (amount_xof > 0),
  method public.payment_method NOT NULL,
  reference text NOT NULL CHECK (length(trim(reference)) BETWEEN 2 AND 100),
  proof_path text,
  status public.payment_status NOT NULL DEFAULT 'pending',
  submitted_by uuid NOT NULL DEFAULT auth.uid(),
  decided_by uuid,
  decided_at timestamptz,
  decision_note text CHECK (length(decision_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_shop_created_idx ON public.payments(shop_id, created_at DESC);
CREATE INDEX payments_status_created_idx ON public.payments(status, created_at DESC);
CREATE INDEX payments_plan_id_idx ON public.payments(plan_id);
GRANT SELECT, INSERT ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own shop payments or admin" ON public.payments FOR SELECT TO authenticated
  USING (shop_id IN (SELECT id FROM public.shops WHERE owner_id = (SELECT auth.uid()))
         OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin')));
CREATE POLICY "Owner declares pending payment" ON public.payments FOR INSERT TO authenticated
  WITH CHECK (shop_id IN (SELECT id FROM public.shops WHERE owner_id = (SELECT auth.uid()))
              AND status = 'pending' AND decided_by IS NULL AND decided_at IS NULL
              AND submitted_by = (SELECT auth.uid()));

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON public.audit_logs(created_at DESC);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads audit" ON public.audit_logs FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')));

CREATE TABLE public.platform_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  support_phone text CHECK (length(support_phone) <= 30),
  support_email text CHECK (length(support_email) <= 120),
  payment_instructions text CHECK (length(payment_instructions) <= 2000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.platform_settings(id) VALUES (true);
GRANT SELECT, UPDATE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read settings" ON public.platform_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin updates settings" ON public.platform_settings FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'super_admin')));
CREATE TRIGGER settings_touch BEFORE UPDATE ON public.platform_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Audit plan and settings changes
CREATE OR REPLACE FUNCTION public.audit_admin_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (auth.uid(), lower(TG_OP), TG_TABLE_NAME,
          CASE WHEN TG_TABLE_NAME = 'plans' THEN (to_jsonb(new)->>'id')::uuid END,
          jsonb_build_object('new', to_jsonb(new), 'old', CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(old) END));
  RETURN new;
END $$;
REVOKE EXECUTE ON FUNCTION public.audit_admin_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER plans_audit AFTER INSERT OR UPDATE ON public.plans FOR EACH ROW EXECUTE FUNCTION public.audit_admin_change();
CREATE TRIGGER settings_audit AFTER UPDATE ON public.platform_settings FOR EACH ROW EXECUTE FUNCTION public.audit_admin_change();

CREATE OR REPLACE FUNCTION public.review_payment(payment_id uuid, approve boolean, note text DEFAULT NULL)
RETURNS public.payment_status LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); p public.payments; pl public.plans; s public.shops; new_end timestamptz;
BEGIN
  IF uid IS NULL OR NOT public.has_role(uid, 'super_admin') THEN RAISE EXCEPTION 'Accès réservé au Super Admin'; END IF;
  IF length(coalesce(note, '')) > 500 THEN RAISE EXCEPTION 'Note trop longue'; END IF;
  SELECT * INTO p FROM public.payments WHERE id = payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paiement introuvable'; END IF;
  IF p.status <> 'pending' THEN RAISE EXCEPTION 'Paiement déjà traité'; END IF;
  IF approve THEN
    SELECT * INTO pl FROM public.plans WHERE id = p.plan_id;
    IF p.amount_xof < pl.price_xof THEN RAISE EXCEPTION 'Montant inférieur au prix du forfait'; END IF;
    SELECT * INTO s FROM public.shops WHERE id = p.shop_id FOR UPDATE;
    new_end := greatest(now(), coalesce(s.current_period_end, now())) + make_interval(days => pl.duration_days);
    UPDATE public.shops SET subscription_status = 'active', plan_id = pl.id, current_period_end = new_end WHERE id = s.id;
  END IF;
  UPDATE public.payments SET status = CASE WHEN approve THEN 'approved'::payment_status ELSE 'rejected'::payment_status END,
    decided_by = uid, decided_at = now(), decision_note = nullif(trim(note), '') WHERE id = p.id;
  INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details)
  VALUES (uid, CASE WHEN approve THEN 'payment_approved' ELSE 'payment_rejected' END, 'payments', p.id,
          jsonb_build_object('shop_id', p.shop_id, 'amount_xof', p.amount_xof, 'reference', p.reference,
                             'note', nullif(trim(note), ''), 'period_end', new_end));
  RETURN CASE WHEN approve THEN 'approved'::payment_status ELSE 'rejected'::payment_status END;
END $$;
REVOKE EXECUTE ON FUNCTION public.review_payment(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_payment(uuid, boolean, text) TO authenticated;

-- Proof files: path <shop_id>/<file>
CREATE POLICY "Owner uploads proof" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'payment-proofs' AND (storage.foldername(name))[1] IN
    (SELECT id::text FROM public.shops WHERE owner_id = (SELECT auth.uid())));
CREATE POLICY "Owner or admin reads proof" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'payment-proofs' AND ((storage.foldername(name))[1] IN
    (SELECT id::text FROM public.shops WHERE owner_id = (SELECT auth.uid()))
    OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'))));