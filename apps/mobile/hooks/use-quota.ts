import { useEffect } from "react";
import type { ToolId } from "../constants/tools";
import { useAuthStore } from "../stores/auth-store";

/** Cache hanya untuk tampilan. Refresh otomatis hanya pada dashboard/rincian kuota. */
export function useQuota(toolId?: ToolId, refreshOnMount = false) {
  const quota = useAuthStore((s) => s.quota);
  const staleCache = useAuthStore((s) => s.staleCache);
  const error = useAuthStore((s) => s.error);
  const refreshQuota = useAuthStore((s) => s.refreshQuota);

  useEffect(() => {
    if (refreshOnMount) void refreshQuota();
  }, [refreshOnMount, refreshQuota]);

  return {
    quota,
    staleCache,
    error,
    toolQuota: toolId && quota ? quota.tools[toolId] ?? null : null,
    refreshQuota
  };
}
