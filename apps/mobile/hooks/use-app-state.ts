import { useEffect } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useAuthStore } from "../stores/auth-store";

/** Sinkronisasi ulang saat aplikasi kembali ke foreground, tanpa polling. */
export function useForegroundSync(): void {
  const refreshSession = useAuthStore((s) => s.refreshSession);

  useEffect(() => {
    let lastSync = 0;
    const subscription = AppState.addEventListener("change", (state: AppStateStatus) => {
      if (state !== "active") return;
      const now = Date.now();
      if (now - lastSync < 60_000) return;
      lastSync = now;
      if (useAuthStore.getState().token) void refreshSession();
    });
    return () => subscription.remove();
  }, [refreshSession]);
}
