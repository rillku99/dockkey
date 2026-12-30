import { AppError } from "../../middleware/error-handler.js";
import { requireProviderConfig } from "../../config/env.js";
import { fetchProvider, record } from "../http-client.js";

function safeMessage(value, secret = "") {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const text = value.trim().slice(0, 200);
  return secret ? text.split(secret).join("[redacted]") : text;
}

function mapFailure(status, raw, secret) {
  if (status === 401 || status === 403) {
    return new AppError(502, "PROVIDER_AUTH_FAILED", "Layanan aktivasi menolak kredensial server. Hubungi pengembang.");
  }
  if (status === 429) {
    return new AppError(429, "PROVIDER_QUOTA_OR_RATE_LIMIT", "Kuota layanan aktivasi tercapai. Coba lagi nanti.");
  }
  if (status >= 500) {
    return new AppError(502, "PROVIDER_UNAVAILABLE", "Layanan aktivasi sedang bermasalah. Coba lagi nanti.");
  }
  const r = record(raw);
  const nested = record(r.error);
  const message =
    safeMessage(r.message, secret) ??
    safeMessage(nested.message, secret) ??
    safeMessage(r.error, secret) ??
    "Layanan aktivasi menolak permintaan.";
  return new AppError(400, "PROVIDER_REQUEST_FAILED", message);
}

function normalize(action, email, raw, secret) {
  const r = record(raw);
  const nested = record(r.data);
  const success = r.success !== false && nested.success !== false && r.status !== "error";
  if (!success) {
    const message = safeMessage(r.message, secret) ?? safeMessage(nested.message, secret) ??
      "Penyedia tidak memproses permintaan ini.";
    throw new AppError(422, "PROVIDER_REJECTED", message);
  }
  // Session token dari penyedia sengaja tidak diteruskan ke aplikasi.
  return {
    success: true,
    status: action === "send" ? "accepted" : "completed",
    email,
    message:
      safeMessage(r.message, secret) ??
      safeMessage(nested.message, secret) ??
      (action === "send"
        ? "Permintaan pengiriman magic link diterima provider."
        : "Magic link berhasil diproses provider.")
  };
}

/**
 * Adapter AM API Service (kontrak terverifikasi):
 * POST /api/send-link   { email }
 * POST /api/verify-link { email, magicLink }
 * x-api-key hanya di server.
 */
export function createAlightMotionProvider(config) {
  return async function runAlightMotion({ action, email, magicLink }) {
    const settings = config.providers;
    requireProviderConfig(settings.amApiKey, "Layanan Alight Motion belum dikonfigurasi di server.");
    if (action === "verify" && (!magicLink || !/^https:\/\//i.test(magicLink))) {
      throw new AppError(400, "INVALID_MAGIC_LINK", "Masukkan tautan magic link HTTPS yang valid.");
    }

    const url = new URL(action === "send" ? "/api/send-link" : "/api/verify-link", settings.amApiBaseUrl);
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new AppError(503, "PROVIDER_ENDPOINT_NOT_CONFIGURED", "Konfigurasi layanan aktivasi tidak valid.");
    }
    const payload = action === "send" ? { email } : { email, magicLink };
    const response = await fetchProvider(url.toString(), {
      method: "POST",
      timeoutMs: settings.amTimeoutMs,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": settings.amApiKey
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) throw mapFailure(response.status, response.json, settings.amApiKey);
    if (!response.json || typeof response.json !== "object" || Array.isArray(response.json)) {
      throw new AppError(502, "BAD_PROVIDER_RESPONSE", "Respons layanan aktivasi tidak valid.");
    }
    return normalize(action, email, response.json, settings.amApiKey);
  };
}
