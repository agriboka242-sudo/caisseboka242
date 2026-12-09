CREATE OR REPLACE FUNCTION public.get_payment_info()
RETURNS TABLE (payment_instructions text, support_phone text, support_email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT s.payment_instructions, s.support_phone, s.support_email FROM public.platform_settings s LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.get_payment_info() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_payment_info() TO authenticated, service_role;

CREATE UNIQUE INDEX payments_one_pending_per_shop ON public.payments (shop_id) WHERE status = 'pending';

ALTER TABLE public.payments ADD CONSTRAINT payments_proof_in_shop_folder
  CHECK (proof_path IS NULL OR proof_path LIKE shop_id::text || '/%');
ALTER TABLE public.payments ADD CONSTRAINT payments_amount_positive CHECK (amount_xof > 0) NOT VALID;
ALTER TABLE public.payments ADD CONSTRAINT payments_reference_length CHECK (char_length(btrim(reference)) BETWEEN 3 AND 80) NOT VALID;