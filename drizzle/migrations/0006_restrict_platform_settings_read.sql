DROP POLICY "Read settings" ON public.platform_settings;
CREATE POLICY "Admin reads settings" ON public.platform_settings FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));