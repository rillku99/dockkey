import { create } from "zustand";
import { loadOnboarding, saveOnboarding, type OnboardingState } from "../services/cache";

type AppState = OnboardingState & {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  completePermissions: () => Promise<void>;
  acceptTerms: () => Promise<void>;
};

export const useAppStore = create<AppState>((set, get) => ({
  permissionsExplained: false,
  termsAccepted: false,
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const state = await loadOnboarding();
    set({ ...state, hydrated: true });
  },

  completePermissions: async () => {
    set({ permissionsExplained: true });
    await saveOnboarding({ permissionsExplained: true, termsAccepted: get().termsAccepted });
  },

  acceptTerms: async () => {
    set({ termsAccepted: true });
    await saveOnboarding({ permissionsExplained: get().permissionsExplained, termsAccepted: true });
  }
}));
