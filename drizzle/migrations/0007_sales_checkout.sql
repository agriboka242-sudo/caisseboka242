CREATE TABLE public.sales (
  id uuid PRIMARY KEY,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  total_xof integer NOT NULL DEFAULT 0 CHECK (total_xof >= 0),
  payment_method text NOT NULL CHECK (payment_method IN ('especes','mobile_money')),
  amount_received_xof integer CHECK (amount_received_xof IS NULL OR amount_received_xof >= 0),
  sold_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_shop_sold_idx ON public.sales (shop_id, sold_at DESC);

CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  product_name text NOT NULL,
  quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
  unit_price_xof integer NOT NULL CHECK (unit_price_xof >= 0),
  line_total_xof integer NOT NULL CHECK (line_total_xof >= 0),
  UNIQUE (sale_id, product_id)
);
CREATE INDEX sale_items_shop_idx ON public.sale_items (shop_id);
CREATE INDEX sale_items_product_idx ON public.sale_items (product_id);

ALTER TABLE public.stock_movements ADD COLUMN sale_id uuid REFERENCES public.sales(id) ON DELETE SET NULL;
CREATE INDEX stock_movements_sale_idx ON public.stock_movements (sale_id);

GRANT SELECT ON public.sales, public.sale_items TO authenticated;
GRANT ALL ON public.sales, public.sale_items TO service_role;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Shop reads sales" ON public.sales FOR SELECT TO authenticated USING (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop reads sale items" ON public.sale_items FOR SELECT TO authenticated USING (shop_id = (SELECT public.my_shop_id()));

-- One sale = one transaction; the same sale id is applied at most once.
CREATE OR REPLACE FUNCTION public.record_sale(
  p_sale_id uuid, p_items jsonb, p_payment_method text,
  p_amount_received integer DEFAULT NULL, p_sold_at timestamptz DEFAULT now()
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop uuid := public.my_shop_id();
  v_sale public.sales%ROWTYPE;
  v_prod public.products%ROWTYPE;
  v_line record;
  v_after numeric(14,3);
  v_line_total bigint;
  v_total bigint := 0;
BEGIN
  IF auth.uid() IS NULL OR v_shop IS NULL THEN RAISE EXCEPTION 'Aucune boutique'; END IF;
  IF p_sale_id IS NULL OR p_items IS NULL OR p_payment_method IS NULL THEN RAISE EXCEPTION 'Paramètres manquants'; END IF;
  IF p_payment_method NOT IN ('especes','mobile_money') THEN RAISE EXCEPTION 'Mode de paiement invalide'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id;
  IF FOUND THEN
    IF v_sale.shop_id <> v_shop THEN RAISE EXCEPTION 'Vente invalide'; END IF;
    RETURN jsonb_build_object('sale_id', v_sale.id, 'total_xof', v_sale.total_xof, 'duplicate', true);
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 200 THEN RAISE EXCEPTION 'Panier vide ou invalide'; END IF;

  INSERT INTO public.sales (id, shop_id, payment_method, sold_at, created_by)
  VALUES (p_sale_id, v_shop, p_payment_method, coalesce(p_sold_at, now()), auth.uid());

  FOR v_line IN
    SELECT (e->>'product_id')::uuid AS product_id, sum((e->>'quantity')::numeric) AS quantity
    FROM jsonb_array_elements(p_items) e GROUP BY 1 ORDER BY 1
  LOOP
    IF v_line.product_id IS NULL OR v_line.quantity IS NULL OR v_line.quantity::text = 'NaN' OR v_line.quantity <= 0
       OR v_line.quantity >= 100000000000 OR v_line.quantity <> round(v_line.quantity, 3) THEN
      RAISE EXCEPTION 'Quantité invalide dans le panier';
    END IF;
    SELECT * INTO v_prod FROM public.products WHERE id = v_line.product_id AND shop_id = v_shop FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produit introuvable'; END IF;
    IF v_prod.is_archived THEN RAISE EXCEPTION 'Produit archivé : %', v_prod.name; END IF;
    v_after := v_prod.quantity - v_line.quantity;
    IF v_after < 0 THEN RAISE EXCEPTION 'Stock insuffisant pour %', v_prod.name; END IF;
    v_line_total := round(v_line.quantity * v_prod.sale_price_xof);
    v_total := v_total + v_line_total;
    IF v_total > 2000000000 THEN RAISE EXCEPTION 'Montant de la vente trop élevé'; END IF;

    INSERT INTO public.sale_items (sale_id, shop_id, product_id, product_name, quantity, unit_price_xof, line_total_xof)
    VALUES (p_sale_id, v_shop, v_prod.id, v_prod.name, v_line.quantity, v_prod.sale_price_xof, v_line_total);
    INSERT INTO public.stock_movements (client_op_id, shop_id, product_id, kind, quantity_delta, quantity_after, requested_quantity, reason, occurred_at, created_by, sale_id)
    VALUES (md5(p_sale_id::text || v_prod.id::text)::uuid, v_shop, v_prod.id, 'sale', -v_line.quantity, v_after, v_line.quantity, 'Vente', coalesce(p_sold_at, now()), auth.uid(), p_sale_id);
    UPDATE public.products SET quantity = v_after WHERE id = v_prod.id;
  END LOOP;

  IF p_payment_method = 'especes' AND (p_amount_received IS NULL OR p_amount_received < v_total) THEN RAISE EXCEPTION 'Montant reçu insuffisant'; END IF;
  UPDATE public.sales SET total_xof = v_total, amount_received_xof = CASE WHEN p_payment_method = 'especes' THEN p_amount_received END WHERE id = p_sale_id;
  RETURN jsonb_build_object('sale_id', p_sale_id, 'total_xof', v_total, 'duplicate', false);
END $$;
REVOKE EXECUTE ON FUNCTION public.record_sale(uuid, jsonb, text, integer, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_sale(uuid, jsonb, text, integer, timestamptz) TO authenticated, service_role;