import { getAuth } from "@react-native-firebase/auth";
import { loadIdToken } from "./cache";
import type {
  ApiEnvelope, MediaInfo, PresetResult, QuotaSnapshot, UserProfile, UserSettings, UsageLog
} from "./types";

const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "") || "";
const DEFAULT_TIMEOUT_MS = 30000;
const LONG_TIMEOUT_MS = 210000;

export class ApiError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
    this.name = "ApiError";
  }
}

let activeToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setApiToken(token: string | null): void {
  activeToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

export function getApiBaseUrl(): string {
  return BASE_URL;
}

export function generateRequestId(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isAllowedBaseUrl(url: string): boolean {
  if (/^https:\/\//i.test(url)) return true;
  return __DEV__ && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+)(:\d+)?/i.test(url);
}

/** Memperoleh token aktif: prioritas refresh dari Firebase currentUser agar tidak kedaluwarsa setelah 1 jam. */
async function resolveActiveToken(): Promise<string | null> {
  try {
    const currentUser = getAuth().currentUser;
    if (currentUser) {
      const refreshed = await currentUser.getIdToken(false);
      if (refreshed) {
        activeToken = refreshed;
        return refreshed;
      }
    }
  } catch {
    // Jika gagal refresh dari SDK, fallback ke memori / SecureStore.
  }
  if (activeToken) return activeToken;
  const stored = await loadIdToken();
  if (stored) activeToken = stored;
  return activeToken;
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number; auth?: boolean } = {}
): Promise<ApiEnvelope<T>> {
  if (!BASE_URL) throw new ApiError("Alamat API belum dikonfigurasi.", "NOT_CONFIGURED");
  if (!isAllowedBaseUrl(BASE_URL)) throw new ApiError("Koneksi API tidak aman.", "INSECURE_BASE_URL");

  const { method = "GET", body, timeoutMs = DEFAULT_TIMEOUT_MS, auth = true } = options;
  const token = auth ? await resolveActiveToken() : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const payload = (await response.json().catch(() => ({}))) as
      | ApiEnvelope<T>
      | { error?: { code?: string; message?: string } };

    if (!response.ok) {
      const failure = payload as { error?: { code?: string; message?: string } };
      if (response.status === 401) onUnauthorized?.();
      throw new ApiError(
        failure.error?.message ?? "Permintaan gagal. Periksa koneksi lalu coba lagi.",
        failure.error?.code,
        response.status
      );
    }
    if (!("data" in payload)) throw new ApiError("Respons layanan tidak valid.", "INVALID_RESPONSE", response.status);
    return payload as ApiEnvelope<T>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError("Koneksi timeout. Periksa internet lalu coba lagi.", "TIMEOUT");
    }
    throw new ApiError("Tidak dapat terhubung ke layanan DockKey. Periksa koneksi internet.", "NETWORK");
  } finally {
    clearTimeout(timer);
  }
}

export type AuthSession = { user: UserProfile; settings: UserSettings; quota: QuotaSnapshot };

export function authWithGoogle(idToken: string): Promise<ApiEnvelope<AuthSession>> {
  return request<AuthSession>("/api/auth/google", {
    method: "POST",
    body: { idToken },
    auth: false
  });
}

export function getMe(): Promise<ApiEnvelope<AuthSession>> {
  return request<AuthSession>("/api/auth/me");
}

export function logout(): Promise<ApiEnvelope<{ signedOut: boolean }>> {
  return request<{ signedOut: boolean }>("/api/auth/logout", { method: "POST" });
}

export function getProfile(): Promise<ApiEnvelope<UserProfile>> {
  return request<UserProfile>("/api/user/profile");
}

export function updateSettings(settings: Partial<UserSettings>): Promise<ApiEnvelope<UserSettings>> {
  return request<UserSettings>("/api/user/settings", { method: "PATCH", body: settings });
}

export function getQuota(): Promise<ApiEnvelope<QuotaSnapshot>> {
  return request<QuotaSnapshot>("/api/user/quota");
}

export function getUsage(): Promise<ApiEnvelope<{ items: UsageLog[] }>> {
  return request<{ items: UsageLog[] }>("/api/user/usage");
}

export type AlightMotionResult = {
  success: boolean;
  status: "accepted" | "completed";
  email: string;
  message: string;
};

export function runAlightMotion(
  input: { action: "send" | "verify"; email: string; magicLink?: string },
  requestId: string
): Promise<ApiEnvelope<AlightMotionResult>> {
  return request<AlightMotionResult>("/api/tools/alight-motion", {
    method: "POST",
    body: { ...input, requestId }
  });
}

export function resolveMedia(url: string, requestId: string, quality?: string): Promise<ApiEnvelope<MediaInfo>> {
  return request<MediaInfo>("/api/tools/media-downloader", {
    method: "POST",
    body: { url, requestId, ...(quality ? { quality } : {}) },
    timeoutMs: LONG_TIMEOUT_MS
  });
}

export type RemoveBgResult = { image: string; bytes: number; format: string; provider: string };

export function removeBackground(
  input: { image: string; filename?: string },
  requestId: string
): Promise<ApiEnvelope<RemoveBgResult>> {
  return request<RemoveBgResult>("/api/tools/remove-bg", {
    method: "POST",
    body: { ...input, requestId },
    timeoutMs: LONG_TIMEOUT_MS
  });
}

export function findPreset(url: string, requestId: string): Promise<ApiEnvelope<PresetResult>> {
  return request<PresetResult>("/api/tools/am-tiktok-preset", {
    method: "POST",
    body: { url, requestId },
    timeoutMs: LONG_TIMEOUT_MS
  });
}
