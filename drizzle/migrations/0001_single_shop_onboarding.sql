CREATE UNIQUE INDEX shops_one_owner_idx ON public.shops(owner_id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles(id, full_name, phone)
  VALUES (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'), new.raw_user_meta_data->>'phone');
  INSERT INTO public.user_roles(user_id, role) VALUES (new.id, 'merchant');
  RETURN new;
END $$;

CREATE OR REPLACE FUNCTION public.create_my_shop(shop_name text, full_name text, phone text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); shop_id uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Connexion requise'; END IF;
  IF NOT public.has_role(uid, 'merchant') THEN RAISE EXCEPTION 'Compte commerçant requis'; END IF;
  IF length(trim(shop_name)) NOT BETWEEN 2 AND 100 OR shop_name IS NULL
     OR length(trim(full_name)) NOT BETWEEN 2 AND 100 OR full_name IS NULL
     OR length(coalesce(phone, '')) > 30 THEN
    RAISE EXCEPTION 'Informations invalides';
  END IF;
  IF EXISTS (SELECT 1 FROM public.shops WHERE owner_id = uid) THEN
    RAISE EXCEPTION 'Votre compte possède déjà une boutique';
  END IF;
  UPDATE public.profiles SET full_name = trim(create_my_shop.full_name),
    phone = nullif(trim(create_my_shop.phone), '') WHERE id = uid;
  INSERT INTO public.shops(owner_id, name, country_code, currency, timezone, subscription_status, trial_ends_at)
  VALUES (uid, trim(shop_name), 'CI', 'XOF', 'Africa/Abidjan', 'trialing', now() + interval '14 days')
  RETURNING id INTO shop_id;
  RETURN shop_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_my_shop(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_my_shop(text,text,text) TO authenticated;