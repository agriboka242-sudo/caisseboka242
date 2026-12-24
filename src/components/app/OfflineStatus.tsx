import { useCallback, useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pendingOfflineOperations } from "@/lib/offline";
import { syncOfflineOperations } from "@/lib/offline-sync";

export function OfflineStatus() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [pending, setPending] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const refreshQueue = useCallback(async (trySync = false) => {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) {
      setPending(0);
      setSyncError(null);
      return;
    }
    if (trySync && navigator.onLine) {
      const result = await syncOfflineOperations(userId);
      setPending(result.pending);
      setSyncError(result.error);
      if (result.synced > 0) window.dispatchEvent(new Event("offline-sync-complete"));
      return;
    }
    setPending((await pendingOfflineOperations(userId)).length);
  }, []);

  useEffect(() => {
    const update = () => {
      const isOnline = navigator.onLine;
      setOnline(isOnline);
      void refreshQueue(isOnline);
    };
    const queueUpdated = () => void refreshQueue(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    window.addEventListener("offline-queue-updated", queueUpdated);
    void refreshQueue(navigator.onLine);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      window.removeEventListener("offline-queue-updated", queueUpdated);
    };
  }, [refreshQueue]);

  if (online && pending === 0) return null;
  return (
    <div role="status" className={online
      ? "flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950"
      : "flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950"
    }>
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      {!online ? "Hors ligne · les opérations sont enregistrées sur cet appareil." : `${pending} opération(s) en attente de synchronisation.`}
      {syncError && <span className="ml-1">{syncError}</span>}
    </div>
  );
}
