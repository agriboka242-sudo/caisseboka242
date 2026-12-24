import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const startInput = z.object({
  id: z.string().uuid(), shopId: z.string().uuid(), planId: z.string().uuid(),
  network: z.string().regex(/^[a-z0-9_]{2,60}$/),
  email: z.string().email().max(254), first: z.string().trim().min(1).max(80),
  last: z.string().trim().min(1).max(80), phone: z.string().regex(/^\+225\d{10}$/),
  otp: z.string().max(30).optional(),
});

export const listSasPayNetworks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { networks } = await import("./saspay.server");
    return networks();
  });

export const startSasPay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(startInput)
  .handler(async ({ data, context }) => {
    const { startPayment } = await import("./saspay.server");
    return startPayment(context.userId, data);
  });

export const verifySasPay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { verifyIntent } = await import("./saspay.server");
    return verifyIntent(data.id, context.userId);
  });
