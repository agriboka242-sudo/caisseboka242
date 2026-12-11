import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, CheckCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { markNotificationsRead, notificationsKey, notificationsQuery } from "@/lib/notifications";
import { formatDate } from "@/lib/account";

export function NotificationBell({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const query = useQuery(notificationsQuery(userId));
  const lastSignature = useRef<string | null>(null);
  useEffect(() => {
    if (!query.data) return;
    const signature = query.data.items.map((item) => item.id).join(",");
    if (lastSignature.current !== null && lastSignature.current !== signature) {
      void qc.invalidateQueries({ queryKey: ["account"] });
      void qc.invalidateQueries({ queryKey: ["billing"] });
    }
    lastSignature.current = signature;
  }, [query.data, qc]);
  const read = useMutation({
    mutationFn: (id: string | undefined) => markNotificationsRead(userId, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: notificationsKey(userId) }),
    onError: (error) => toast.error(error.message),
  });
  const unread = query.data?.unread ?? 0;
  return (
    <Popover open={open} onOpenChange={(value) => { setOpen(value); if (value) void query.refetch(); }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative shrink-0" aria-label={unread ? `Notifications, ${unread} non lues` : "Notifications"} title="Notifications">
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-success px-1 text-[10px] font-semibold text-success-foreground">{unread > 99 ? "99+" : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between gap-2 border-b p-4">
          <h2 className="font-semibold">Notifications</h2>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" title="Actualiser" aria-label="Actualiser les notifications" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw className="size-4" /></Button>
            <Button variant="ghost" size="icon" title="Tout marquer comme lu" aria-label="Tout marquer comme lu" disabled={!unread || read.isPending} onClick={() => read.mutate(undefined)}><CheckCheck className="size-4" /></Button>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {query.isPending ? <p role="status" className="p-4 text-sm text-muted-foreground">Chargement…</p> : query.isError ? <p role="alert" className="p-4 text-sm text-destructive">{query.error.message}</p> : !query.data?.items.length ? <p className="p-6 text-center text-sm text-muted-foreground">Aucune notification</p> : query.data.items.map((item) => (
            <div key={item.id} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b p-4 last:border-0 ${item.read_at ? "" : "bg-muted/50"}`}>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold">{!item.read_at && <span className="size-2 shrink-0 rounded-full bg-success" />}{item.title}</p>
                <p className="mt-1 break-words text-sm text-muted-foreground">{item.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">{formatDate(item.created_at)}</p>
                <Link to="/app/abonnement" className="mt-2 inline-block text-sm text-primary underline underline-offset-4" onClick={() => { if (!item.read_at) read.mutate(item.id); setOpen(false); }}>Voir mon abonnement</Link>
              </div>
              {!item.read_at && <Button variant="ghost" size="icon" title="Marquer comme lu" aria-label={`Marquer comme lu : ${item.title}`} disabled={read.isPending} onClick={() => read.mutate(item.id)}><Check className="size-4" /></Button>}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}