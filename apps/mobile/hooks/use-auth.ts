import { useAuthStore } from "../stores/auth-store";

export function useAuth() {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const settings = useAuthStore((s) => s.settings);
  const hydrated = useAuthStore((s) => s.hydrated);
  const loading = useAuthStore((s) => s.loading);
  const error = useAuthStore((s) => s.error);
  const staleCache = useAuthStore((s) => s.staleCache);
  return {
    token,
    user,
    settings,
    hydrated,
    loading,
    error,
    staleCache,
    isAuthenticated: Boolean(token && user)
  };
}
