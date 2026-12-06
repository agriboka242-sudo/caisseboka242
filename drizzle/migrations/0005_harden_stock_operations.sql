-- Existing shop_id is the store identity; preserve the established schema.
ALTER TABLE public.stock_movements ADD COLUMN requested_quantity numeric(14,3);
UPDATE public.stock_movements SET requested_quantity = CASE WHEN kind IN ('exit','sale') THEN -quantity_delta WHEN kind = 'inventory' THEN quantity_after ELSE quantity_delta END WHERE requested_quantity IS NULL;

CREATE OR REPLACE FUNCTION public.protect_product_stock()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.shop_id IS DISTINCT FROM OLD.shop_id THEN RAISE EXCEPTION 'Identité du produit non modifiable'; END IF;
  IF NEW.quantity IS DISTINCT FROM OLD.quantity AND current_user IN ('authenticated','anon','authenticator') THEN
    RAISE EXCEPTION 'La quantité change uniquement par un mouvement de stock';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.record_initial_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.quantity < 0 THEN RAISE EXCEPTION 'Quantité initiale invalide'; END IF;
  IF NEW.photo_path IS NOT NULL AND split_part(NEW.photo_path, '/', 1) <> NEW.shop_id::text THEN RAISE EXCEPTION 'Photo invalide pour cette boutique'; END IF;
  IF NEW.quantity <> 0 THEN
    INSERT INTO public.stock_movements (client_op_id, shop_id, product_id, kind, quantity_delta, quantity_after, requested_quantity, reason, created_by)
    VALUES (gen_random_uuid(), NEW.shop_id, NEW.id, 'initial', NEW.quantity, NEW.quantity, NEW.quantity, 'Stock initial', auth.uid());
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.check_product_category()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = NEW.category_id AND c.shop_id = NEW.shop_id) THEN RAISE EXCEPTION 'Catégorie invalide pour cette boutique'; END IF;
  IF NEW.photo_path IS NOT NULL AND split_part(NEW.photo_path, '/', 1) <> NEW.shop_id::text THEN RAISE EXCEPTION 'Photo invalide pour cette boutique'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_check_photo BEFORE UPDATE OF photo_path ON public.products FOR EACH ROW EXECUTE FUNCTION public.check_product_category();

CREATE OR REPLACE FUNCTION public.guard_product_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.quantity <> 0 OR EXISTS (SELECT 1 FROM public.stock_movements m WHERE m.product_id = OLD.id) THEN
    RAISE EXCEPTION 'Produit avec stock ou historique : archivez-le au lieu de le supprimer';
  END IF;
  RETURN OLD;
END $$;

CREATE OR REPLACE FUNCTION public.record_stock_movement(
  p_client_op_id uuid, p_product_id uuid, p_kind public.stock_movement_kind,
  p_quantity numeric, p_reason text DEFAULT NULL, p_occurred_at timestamptz DEFAULT now()
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shop uuid := public.my_shop_id();
  v_prod public.products%ROWTYPE;
  v_existing public.stock_movements%ROWTYPE;
  v_delta numeric(14,3);
  v_after numeric(14,3);
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR v_shop IS NULL THEN RAISE EXCEPTION 'Aucune boutique'; END IF;
  IF p_client_op_id IS NULL OR p_product_id IS NULL OR p_quantity IS NULL OR p_kind IS NULL THEN RAISE EXCEPTION 'Paramètres manquants'; END IF;
  IF p_kind = 'initial' THEN RAISE EXCEPTION 'Type de mouvement non autorisé'; END IF;
  IF p_quantity::text IN ('NaN','Infinity','-Infinity') OR abs(p_quantity) >= 100000000000 OR p_quantity <> round(p_quantity, 3) THEN RAISE EXCEPTION 'Quantité invalide (3 décimales maximum)'; END IF;
  IF p_reason IS NOT NULL AND char_length(p_reason) > 200 THEN RAISE EXCEPTION 'Motif trop long'; END IF;
  IF p_kind IN ('entry','exit','sale') AND p_quantity <= 0 THEN RAISE EXCEPTION 'La quantité doit être positive'; END IF;
  IF p_kind = 'inventory' AND p_quantity < 0 THEN RAISE EXCEPTION 'Quantité comptée invalide'; END IF;
  IF p_kind = 'adjustment' AND p_quantity = 0 THEN RAISE EXCEPTION 'Ajustement nul'; END IF;

  -- Serialize on operation identity, including requests for different products.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_client_op_id::text, 0));
  SELECT * INTO v_existing FROM public.stock_movements WHERE client_op_id = p_client_op_id;
  IF FOUND THEN
    IF v_existing.shop_id <> v_shop OR v_existing.product_id <> p_product_id OR v_existing.kind <> p_kind OR v_existing.requested_quantity IS DISTINCT FROM p_quantity THEN RAISE EXCEPTION 'Identifiant déjà utilisé pour une autre opération'; END IF;
    RETURN jsonb_build_object('movement_id', v_existing.id, 'quantity_after', v_existing.quantity_after, 'duplicate', true);
  END IF;

  SELECT * INTO v_prod FROM public.products WHERE id = p_product_id AND shop_id = v_shop FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produit introuvable'; END IF;
  IF v_prod.is_archived THEN RAISE EXCEPTION 'Produit archivé'; END IF;
  v_delta := CASE p_kind WHEN 'entry' THEN p_quantity WHEN 'exit' THEN -p_quantity WHEN 'sale' THEN -p_quantity WHEN 'adjustment' THEN p_quantity WHEN 'inventory' THEN p_quantity - v_prod.quantity END;
  v_after := v_prod.quantity + v_delta;
  IF v_after < 0 THEN RAISE EXCEPTION 'Stock insuffisant'; END IF;

  INSERT INTO public.stock_movements (client_op_id, shop_id, product_id, kind, quantity_delta, quantity_after, requested_quantity, reason, occurred_at, created_by)
  VALUES (p_client_op_id, v_shop, v_prod.id, p_kind, v_delta, v_after, p_quantity, nullif(btrim(p_reason), ''), coalesce(p_occurred_at, now()), auth.uid()) RETURNING id INTO v_id;
  UPDATE public.products SET quantity = v_after WHERE id = v_prod.id;
  RETURN jsonb_build_object('movement_id', v_id, 'quantity_after', v_after, 'duplicate', false);
END $$;
REVOKE EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, public.stock_movement_kind, numeric, text, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, public.stock_movement_kind, numeric, text, timestamptz) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.record_initial_stock(), public.guard_product_delete(), public.protect_product_stock(), public.check_product_category() FROM public, anon, authenticated;