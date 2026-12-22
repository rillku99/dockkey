import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "dockkey.firebase.idToken";
const ONBOARDING_KEY = "dockkey.onboarding.v1";
const PROFILE_CACHE_KEY = "dockkey.cache.profile.v1";
const QUOTA_CACHE_KEY = "dockkey.cache.quota.v1";
const SETTINGS_CACHE_KEY = "dockkey.cache.settings.v1";

export type OnboardingState = {
  permissionsExplained: boolean;
  termsAccepted: boolean;
};

/** Firebase ID token bersifat sensitif, hanya di SecureStore. */
export async function loadIdToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveIdToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearIdToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
}

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    // Cache opsional; kegagalan penyimpanan lokal tidak boleh memutus alur.
  }
}

export async function loadOnboarding(): Promise<OnboardingState> {
  const cached = await readJson<{ savedAt: number; value: OnboardingState }>(ONBOARDING_KEY);
  return cached?.value ?? { permissionsExplained: false, termsAccepted: false };
}

export async function saveOnboarding(state: OnboardingState): Promise<void> {
  await writeJson(ONBOARDING_KEY, state);
}

export type CachedEntry<T> = { savedAt: number; value: T };

export function loadProfileCache() {
  return readJson<CachedEntry<unknown>>(PROFILE_CACHE_KEY);
}

export function saveProfileCache(value: unknown) {
  return writeJson(PROFILE_CACHE_KEY, value);
}

export function loadQuotaCache() {
  return readJson<CachedEntry<unknown>>(QUOTA_CACHE_KEY);
}

export function saveQuotaCache(value: unknown) {
  return writeJson(QUOTA_CACHE_KEY, value);
}

export function loadSettingsCache() {
  return readJson<CachedEntry<unknown>>(SETTINGS_CACHE_KEY);
}

export function saveSettingsCache(value: unknown) {
  return writeJson(SETTINGS_CACHE_KEY, value);
}

export async function clearPrivateCache(): Promise<void> {
  await Promise.all([
    AsyncStorage.removeItem(PROFILE_CACHE_KEY),
    AsyncStorage.removeItem(QUOTA_CACHE_KEY),
    AsyncStorage.removeItem(SETTINGS_CACHE_KEY)
  ]).catch(() => undefined);
}
