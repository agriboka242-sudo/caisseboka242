CREATE OR REPLACE FUNCTION public.my_shop_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT id FROM public.shops WHERE owner_id = auth.uid() $$;
REVOKE EXECUTE ON FUNCTION public.my_shop_id() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_shop_id() TO authenticated, service_role;

CREATE TYPE public.stock_movement_kind AS ENUM ('initial','entry','exit','adjustment','inventory','sale');

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX categories_shop_name_uidx ON public.categories (shop_id, lower(btrim(name)));

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  sku text CHECK (sku IS NULL OR char_length(sku) BETWEEN 1 AND 64),
  barcode text CHECK (barcode IS NULL OR char_length(barcode) BETWEEN 1 AND 64),
  unit text NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece','kg','g','l','ml','m','carton','paquet','sachet','boite')),
  purchase_price_xof integer NOT NULL DEFAULT 0 CHECK (purchase_price_xof >= 0),
  sale_price_xof integer NOT NULL DEFAULT 0 CHECK (sale_price_xof >= 0),
  quantity numeric(14,3) NOT NULL DEFAULT 0,
  alert_threshold numeric(14,3) NOT NULL DEFAULT 0 CHECK (alert_threshold >= 0),
  photo_path text,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_shop_name_idx ON public.products (shop_id, name);
CREATE INDEX products_category_idx ON public.products (category_id);
CREATE UNIQUE INDEX products_shop_sku_uidx ON public.products (shop_id, sku) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX products_shop_barcode_uidx ON public.products (shop_id, barcode) WHERE barcode IS NOT NULL;

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_op_id uuid NOT NULL UNIQUE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  kind public.stock_movement_kind NOT NULL,
  quantity_delta numeric(14,3) NOT NULL,
  quantity_after numeric(14,3) NOT NULL,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 200),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_movements_shop_created_idx ON public.stock_movements (shop_id, created_at DESC);
CREATE INDEX stock_movements_product_idx ON public.stock_movements (product_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT ALL ON public.categories, public.products, public.stock_movements TO service_role;

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Shop reads categories" ON public.categories FOR SELECT TO authenticated USING (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop inserts categories" ON public.categories FOR INSERT TO authenticated WITH CHECK (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop updates categories" ON public.categories FOR UPDATE TO authenticated USING (shop_id = (SELECT public.my_shop_id())) WITH CHECK (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop deletes categories" ON public.categories FOR DELETE TO authenticated USING (shop_id = (SELECT public.my_shop_id()));

CREATE POLICY "Shop reads products" ON public.products FOR SELECT TO authenticated USING (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop inserts products" ON public.products FOR INSERT TO authenticated WITH CHECK (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop updates products" ON public.products FOR UPDATE TO authenticated USING (shop_id = (SELECT public.my_shop_id())) WITH CHECK (shop_id = (SELECT public.my_shop_id()));
CREATE POLICY "Shop deletes products" ON public.products FOR DELETE TO authenticated USING (shop_id = (SELECT public.my_shop_id()));

CREATE POLICY "Shop reads movements" ON public.stock_movements FOR SELECT TO authenticated USING (shop_id = (SELECT public.my_shop_id()));

-- Category must belong to the same shop
CREATE OR REPLACE FUNCTION public.check_product_category()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.categories c WHERE c.id = NEW.category_id AND c.shop_id = NEW.shop_id) THEN
    RAISE EXCEPTION 'Catégorie invalide pour cette boutique';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_check_category BEFORE INSERT OR UPDATE OF category_id, shop_id ON public.products FOR EACH ROW EXECUTE FUNCTION public.check_product_category();

-- Quantity changes only through record_stock_movement; shop never changes
CREATE OR REPLACE FUNCTION public.protect_product_stock()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.shop_id IS DISTINCT FROM OLD.shop_id THEN RAISE EXCEPTION 'Boutique non modifiable'; END IF;
  IF NEW.quantity IS DISTINCT FROM OLD.quantity AND coalesce(current_setting('africapos.stock_write', true), '') <> 'on' THEN
    RAISE EXCEPTION 'La quantité change uniquement par un mouvement de stock';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER products_protect_stock BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.protect_product_stock();

-- Initial quantity is recorded as a movement
CREATE OR REPLACE FUNCTION public.record_initial_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.quantity <> 0 THEN
    INSERT INTO public.stock_movements (client_op_id, shop_id, product_id, kind, quantity_delta, quantity_after, reason, created_by)
    VALUES (gen_random_uuid(), NEW.shop_id, NEW.id, 'initial', NEW.quantity, NEW.quantity, 'Stock initial', auth.uid());
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_initial_stock() FROM public, anon, authenticated;
CREATE TRIGGER products_initial_stock AFTER INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.record_initial_stock();

-- Controlled deletion: only products without history beyond the initial stock
CREATE OR REPLACE FUNCTION public.guard_product_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.stock_movements m WHERE m.product_id = OLD.id AND m.kind <> 'initial') THEN
    RAISE EXCEPTION 'Produit avec historique de stock : archivez-le au lieu de le supprimer';
  END IF;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_product_delete() FROM public, anon, authenticated;
CREATE TRIGGER products_guard_delete BEFORE DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION public.guard_product_delete();

-- Idempotent stock movement: the same client_op_id is applied at most once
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
  IF v_shop IS NULL THEN RAISE EXCEPTION 'Aucune boutique'; END IF;
  IF p_client_op_id IS NULL OR p_quantity IS NULL THEN RAISE EXCEPTION 'Paramètres manquants'; END IF;
  IF p_kind = 'initial' THEN RAISE EXCEPTION 'Type de mouvement non autorisé'; END IF;
  IF p_reason IS NOT NULL AND char_length(p_reason) > 200 THEN RAISE EXCEPTION 'Motif trop long'; END IF;

  SELECT * INTO v_existing FROM public.stock_movements WHERE client_op_id = p_client_op_id;
  IF FOUND THEN
    IF v_existing.shop_id <> v_shop THEN RAISE EXCEPTION 'Opération invalide'; END IF;
    RETURN jsonb_build_object('movement_id', v_existing.id, 'quantity_after', v_existing.quantity_after, 'duplicate', true);
  END IF;

  SELECT * INTO v_prod FROM public.products WHERE id = p_product_id AND shop_id = v_shop FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Produit introuvable'; END IF;

  IF p_kind IN ('entry','exit','sale') AND p_quantity <= 0 THEN RAISE EXCEPTION 'La quantité doit être positive'; END IF;
  IF p_kind = 'inventory' AND p_quantity < 0 THEN RAISE EXCEPTION 'Quantité comptée invalide'; END IF;
  IF p_kind = 'adjustment' AND p_quantity = 0 THEN RAISE EXCEPTION 'Ajustement nul'; END IF;

  v_delta := CASE p_kind
    WHEN 'entry' THEN p_quantity
    WHEN 'exit' THEN -p_quantity
    WHEN 'sale' THEN -p_quantity
    WHEN 'adjustment' THEN p_quantity
    WHEN 'inventory' THEN p_quantity - v_prod.quantity
  END;
  v_after := v_prod.quantity + v_delta;
  IF p_kind IN ('exit','adjustment') AND v_after < 0 THEN RAISE EXCEPTION 'Stock insuffisant'; END IF;

  INSERT INTO public.stock_movements (client_op_id, shop_id, product_id, kind, quantity_delta, quantity_after, reason, occurred_at, created_by)
  VALUES (p_client_op_id, v_shop, v_prod.id, p_kind, v_delta, v_after, nullif(btrim(p_reason), ''), coalesce(p_occurred_at, now()), auth.uid())
  ON CONFLICT (client_op_id) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    SELECT * INTO v_existing FROM public.stock_movements WHERE client_op_id = p_client_op_id;
    RETURN jsonb_build_object('movement_id', v_existing.id, 'quantity_after', v_existing.quantity_after, 'duplicate', true);
  END IF;

  PERFORM set_config('africapos.stock_write', 'on', true);
  UPDATE public.products SET quantity = v_after WHERE id = v_prod.id;
  PERFORM set_config('africapos.stock_write', '', true);
  RETURN jsonb_build_object('movement_id', v_id, 'quantity_after', v_after, 'duplicate', false);
END $$;
REVOKE EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, public.stock_movement_kind, numeric, text, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_stock_movement(uuid, uuid, public.stock_movement_kind, numeric, text, timestamptz) TO authenticated, service_role;

-- Product photos: private, under <shop_id>/
CREATE POLICY "Shop reads product photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (SELECT public.my_shop_id())::text);
CREATE POLICY "Shop uploads product photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (SELECT public.my_shop_id())::text);
CREATE POLICY "Shop deletes product photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'product-photos' AND (storage.foldername(name))[1] = (SELECT public.my_shop_id())::text);