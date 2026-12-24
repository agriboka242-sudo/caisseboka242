CREATE OR REPLACE FUNCTION public.delete_sale(p_sale_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop uuid := public.my_shop_id();
  v_sale public.sales%ROWTYPE;
  v_item public.sale_items%ROWTYPE;
  v_prod public.products%ROWTYPE;
  v_after numeric(14,3);
BEGIN
  IF auth.uid() IS NULL OR v_shop IS NULL THEN RAISE EXCEPTION 'Aucune boutique'; END IF;
  IF p_sale_id IS NULL THEN RAISE EXCEPTION 'Paramètres manquants'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_sale_id::text, 0));
  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Vente introuvable'; END IF;
  IF v_sale.shop_id <> v_shop THEN RAISE EXCEPTION 'Vente invalide'; END IF;

  FOR v_item IN
    SELECT * FROM public.sale_items
    WHERE sale_id = p_sale_id AND shop_id = v_shop
    ORDER BY product_id
  LOOP
    SELECT * INTO v_prod FROM public.products
    WHERE id = v_item.product_id AND shop_id = v_shop
    FOR UPDATE;

    IF FOUND THEN
      v_after := v_prod.quantity + v_item.quantity;
      INSERT INTO public.stock_movements (
        client_op_id, shop_id, product_id, kind, quantity_delta,
        quantity_after, requested_quantity, reason, occurred_at, created_by
      )
      VALUES (
        gen_random_uuid(), v_shop, v_prod.id, 'entry', v_item.quantity,
        v_after, v_item.quantity, 'Annulation d’une vente accidentelle',
        coalesce(v_sale.sold_at, now()), auth.uid()
      );
      UPDATE public.products SET quantity = v_after WHERE id = v_prod.id;
    END IF;
  END LOOP;

  DELETE FROM public.sales WHERE id = p_sale_id AND shop_id = v_shop;
  RETURN jsonb_build_object('sale_id', p_sale_id, 'deleted', true);
END $$;

REVOKE EXECUTE ON FUNCTION public.delete_sale(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_sale(uuid) TO authenticated, service_role;
