import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineStatus() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950">
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      Hors ligne · données enregistrées sur cet appareil, synchronisation au retour du réseau
    </div>
  );
}
