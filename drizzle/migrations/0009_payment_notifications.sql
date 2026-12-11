ALTER TABLE public.payments ADD COLUMN received_at timestamptz, ADD COLUMN received_by uuid;

CREATE TABLE public.notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
 payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('payment_received','subscription_activated')),
 title text NOT NULL,
 body text NOT NULL,
 read_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(payment_id, kind)
);
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE(read_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Recipient reads notifications" ON public.notifications FOR SELECT TO authenticated USING (recipient_id = (SELECT auth.uid()));
CREATE POLICY "Recipient marks notifications read" ON public.notifications FOR UPDATE TO authenticated USING (recipient_id = (SELECT auth.uid())) WITH CHECK (recipient_id = (SELECT auth.uid()));
CREATE INDEX notifications_recipient_created_idx ON public.notifications(recipient_id, created_at DESC);
CREATE INDEX notifications_shop_idx ON public.notifications(shop_id);
CREATE INDEX notifications_unread_idx ON public.notifications(recipient_id) WHERE read_at IS NULL;

CREATE FUNCTION public.guard_payment_receipt() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
   IF NEW.received_at IS NOT NULL OR NEW.received_by IS NOT NULL THEN RAISE EXCEPTION 'Réception réservée au Super Admin'; END IF;
 ELSE
   IF NEW.status = 'approved' AND OLD.status <> 'approved' AND NEW.received_at IS NULL THEN
     NEW.received_at := NEW.decided_at; NEW.received_by := NEW.decided_by;
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payment_receipt_guard BEFORE INSERT OR UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.guard_payment_receipt();

CREATE FUNCTION public.confirm_payment_received(p_payment_id uuid) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); p public.payments;
BEGIN
 IF uid IS NULL OR NOT public.has_role(uid, 'super_admin') THEN RAISE EXCEPTION 'Accès réservé au Super Admin'; END IF;
 SELECT * INTO p FROM public.payments WHERE id = p_payment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Paiement introuvable'; END IF;
 IF p.received_at IS NOT NULL THEN RETURN p.received_at; END IF;
 IF p.status <> 'pending' THEN RAISE EXCEPTION 'Paiement déjà traité'; END IF;
 UPDATE public.payments SET received_at = now(), received_by = uid WHERE id = p.id RETURNING received_at INTO p.received_at;
 INSERT INTO public.audit_logs(actor_id, action, entity_type, entity_id, details) VALUES (uid, 'payment_received', 'payments', p.id, jsonb_build_object('shop_id',p.shop_id,'amount_xof',p.amount_xof,'reference',p.reference));
 RETURN p.received_at;
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_payment_received(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_payment_received(uuid) TO authenticated;

CREATE FUNCTION public.notify_payment_events() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.shops; plan_name text;
BEGIN
 SELECT * INTO s FROM public.shops WHERE id = NEW.shop_id;
 SELECT name INTO plan_name FROM public.plans WHERE id = NEW.plan_id;
 IF OLD.received_at IS NULL AND NEW.received_at IS NOT NULL THEN
   INSERT INTO public.notifications(recipient_id,shop_id,payment_id,kind,title,body)
   VALUES(s.owner_id,s.id,NEW.id,'payment_received','Paiement reçu',format('Votre paiement de %s XOF pour le forfait %s (réf. %s) a été reçu. L’activation reste en attente de validation par le Super Admin.',NEW.amount_xof,plan_name,NEW.reference)) ON CONFLICT(payment_id,kind) DO NOTHING;
 END IF;
 IF OLD.status <> 'approved' AND NEW.status = 'approved' THEN
   INSERT INTO public.notifications(recipient_id,shop_id,payment_id,kind,title,body)
   VALUES(s.owner_id,s.id,NEW.id,'subscription_activated','Abonnement activé',format('Le Super Admin a activé votre forfait %s pour %s jusqu’au %s.',plan_name,s.name,to_char(s.current_period_end AT TIME ZONE s.timezone,'DD/MM/YYYY'))) ON CONFLICT(payment_id,kind) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_payment_events() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER payment_event_notifications AFTER UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.notify_payment_events();