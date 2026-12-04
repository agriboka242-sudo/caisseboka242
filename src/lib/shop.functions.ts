import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { shopSetupSchema } from "@/lib/onboarding";

export const createShop = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(shopSetupSchema)
  .handler(async ({ data, context }) => {
    const { data: shopId, error } = await context.supabase.rpc("create_my_shop", {
      shop_name: data.shop_name, full_name: data.full_name, phone: data.phone,
    });
    if (error) {
      if (error.code === "23505" || error.message.includes("déjà une boutique")) {
        throw new Error("Votre compte possède déjà une boutique. Revenez à votre tableau de bord.");
      }
      throw new Error("Impossible de créer votre boutique. Réessayez.");
    }
    return { shopId };
  });