import { create } from "zustand";
import {
  authWithGoogle, getMe, getQuota, logout, setApiToken, setUnauthorizedHandler, ApiError
} from "../services/api";
import {
  clearIdToken, clearPrivateCache, loadIdToken, loadProfileCache, loadQuotaCache,
  loadSettingsCache, saveIdToken, saveProfileCache, saveQuotaCache, saveSettingsCache
} from "../services/cache";
import { signInWithGoogleFirebase, signOutFirebase } from "../services/firebase";
import type { QuotaSnapshot, UserProfile, UserSettings } from "../services/types";

type AuthState = {
  hydrated: boolean;
  token: string | null;
  user: UserProfile | null;
  settings: UserSettings | null;
  quota: QuotaSnapshot | null;
  staleCache: boolean;
  loading: boolean;
  error: string | null;
  bootstrap: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  refreshQuota: () => Promise<void>;
  handleSessionExpired: () => Promise<void>;
  clearError: () => void;
};

const FRESH_CACHE_MS = 15 * 60 * 1000;

export const useAuthStore = create<AuthState>((set, get) => ({
  hydrated: false,
  token: null,
  user: null,
  settings: null,
  quota: null,
  staleCache: false,
  loading: false,
  error: null,

  bootstrap: async () => {
    if (get().hydrated) return;
    const token = await loadIdToken();
    setApiToken(token);

    if (!token) {
      const [profileCache, settingsCache, quotaCache] = await Promise.all([
        loadProfileCache(), loadSettingsCache(), loadQuotaCache()
      ]);
      set({
        hydrated: true,
        token: null,
        user: (profileCache?.value as UserProfile) ?? null,
        settings: (settingsCache?.value as UserSettings) ?? null,
        quota: (quotaCache?.value as QuotaSnapshot) ?? null,
        staleCache: true
      });
      return;
    }

    set({ token, loading: true });
    try {
      const session = (await getMe()).data;
      setApiToken(token);
      set({
        hydrated: true,
        token,
        user: session.user,
        settings: session.settings,
        quota: session.quota,
        staleCache: false,
        loading: false
      });
      await Promise.all([
        saveProfileCache(session.user),
        saveSettingsCache(session.settings),
        saveQuotaCache(session.quota)
      ]);
    } catch (error) {
      const isNetwork = error instanceof ApiError && (error.code === "NETWORK" || error.code === "TIMEOUT");
      if (isNetwork) {
        const [profileCache, settingsCache, quotaCache] = await Promise.all([
          loadProfileCache(), loadSettingsCache(), loadQuotaCache()
        ]);
        set({
          hydrated: true,
          token,
          user: (profileCache?.value as UserProfile) ?? null,
          settings: (settingsCache?.value as UserSettings) ?? null,
          quota: (quotaCache?.value as QuotaSnapshot) ?? null,
          staleCache: true,
          loading: false,
          error: "Tidak dapat terhubung ke server. Menampilkan data tersimpan."
        });
      } else {
        await get().handleSessionExpired();
      }
    }
  },

  signInGoogle: async () => {
    set({ loading: true, error: null });
    try {
      const firebaseIdToken = await signInWithGoogleFirebase();
      setApiToken(firebaseIdToken);
      const session = (await authWithGoogle(firebaseIdToken)).data;
      await saveIdToken(firebaseIdToken);
      await Promise.all([
        saveProfileCache(session.user),
        saveSettingsCache(session.settings),
        saveQuotaCache(session.quota)
      ]);
      set({
        hydrated: true,
        token: firebaseIdToken,
        user: session.user,
        settings: session.settings,
        quota: session.quota,
        staleCache: false,
        loading: false,
        error: null
      });
    } catch (error) {
      setApiToken(null);
      set({ loading: false, error: error instanceof Error ? error.message : "Masuk gagal." });
      throw error;
    }
  },

  signOut: async () => {
    const token = get().token;
    set({ loading: true });
    try {
      if (token) {
        setApiToken(token);
        await logout().catch(() => undefined);
      }
    } finally {
      setApiToken(null);
      await signOutFirebase();
      await clearIdToken();
      await clearPrivateCache();
      set({
        token: null,
        user: null,
        settings: null,
        quota: null,
        staleCache: false,
        loading: false,
        error: null
      });
    }
  },

  refreshSession: async () => {
    if (!get().token) return;
    try {
      const session = (await getMe()).data;
      set({ user: session.user, settings: session.settings, quota: session.quota, staleCache: false, error: null });
      await Promise.all([
        saveProfileCache(session.user),
        saveSettingsCache(session.settings),
        saveQuotaCache(session.quota)
      ]);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await get().handleSessionExpired();
      } else {
        set({ staleCache: true, error: "Gagal menyinkronkan data. Menampilkan data tersimpan." });
      }
    }
  },

  refreshQuota: async () => {
    if (!get().token) return;
    try {
      const quota = (await getQuota()).data;
      set({ quota, staleCache: false });
      await saveQuotaCache(quota);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await get().handleSessionExpired();
      } else {
        const cached = await loadQuotaCache();
        const isStale = !cached || Date.now() - cached.savedAt > FRESH_CACHE_MS;
        set({ staleCache: isStale, error: "Gagal memuat kuota terbaru." });
      }
    }
  },

  handleSessionExpired: async () => {
    setApiToken(null);
    await clearIdToken();
    await clearPrivateCache();
    await signOutFirebase().catch(() => undefined);
    set({ token: null, user: null, settings: null, quota: null, staleCache: false, loading: false });
  },

  clearError: () => set({ error: null })
}));

setUnauthorizedHandler(() => {
  void useAuthStore.getState().handleSessionExpired();
});
