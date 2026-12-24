import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { LoadingScreen } from "@/components/app/States";
import { restoreOfflineQueryCache } from "@/lib/offline";
import type { Account } from "@/lib/account";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const sessionUser = sessionData.session?.user;
    if (!sessionUser) throw redirect({ to: "/auth" });

    await restoreOfflineQueryCache(context.queryClient, sessionUser.id);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const cached = context.queryClient.getQueryData<Account | null>(["account"]);
      if (cached?.userId === sessionUser.id) return;
      throw redirect({ to: "/auth" });
    }

    const { data, error } = await supabase.auth.getUser();
    if ((error || !data.user) && !context.queryClient.getQueryData<Account | null>(["account"])) {
      throw redirect({ to: "/auth" });
    }
  },
  pendingComponent: () => <LoadingScreen />,
  component: () => <Outlet />,
});
