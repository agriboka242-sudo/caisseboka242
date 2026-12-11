import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const notificationsKey = (userId: string) => ["notifications", userId];

export const notificationsQuery = (userId: string) => queryOptions({
  queryKey: notificationsKey(userId),
  queryFn: async () => {
    const [rows, unread] = await Promise.all([
      supabase.from("notifications").select("id, kind, title, body, read_at, created_at")
        .eq("recipient_id", userId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
      supabase.from("notifications").select("id", { count: "exact", head: true })
        .eq("recipient_id", userId).is("read_at", null),
    ]);
    if (rows.error || unread.error) throw new Error("Impossible de charger les notifications.");
    return { items: rows.data, unread: unread.count ?? 0 };
  },
  refetchInterval: 30_000,
});

export async function markNotificationsRead(userId: string, id?: string) {
  let request = supabase.from("notifications").update({ read_at: new Date().toISOString() })
    .eq("recipient_id", userId).is("read_at", null);
  if (id) request = request.eq("id", id);
  const { error } = await request;
  if (error) throw new Error("Impossible de marquer les notifications comme lues.");
}