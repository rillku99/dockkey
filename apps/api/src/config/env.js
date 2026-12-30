import { AppError } from "../middleware/error-handler.js";

const DEFAULT_QUOTAS = Object.freeze({
  alight_motion: { limit: 3, unit: "operation", label: "Alight Motion Premium" },
  media_downloader: { limit: 10, unit: "job", label: "Media Downloader" },
  remove_bg: { limit: 5, unit: "image", label: "Remove Background" },
  am_tiktok_preset: { limit: 5, unit: "lookup", label: "AM TikTok Preset" }
});

export const TOOL_IDS = Object.freeze(Object.keys(DEFAULT_QUOTAS));
export const QUOTA_TIMEZONE = "Asia/Jakarta";
export const DEFAULT_PLAN = "free";

function intEnv(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return fallback;
  return Math.trunc(n);
}

function parseOrigins(value) {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseTrustProxy(value, isProduction) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return isProduction ? 1 : false;
  if (raw === "true") return true;
  if (raw === "false" || raw === "0") return false;
  const hops = Number(raw);
  return Number.isInteger(hops) && hops >= 1 && hops <= 10 ? hops : (isProduction ? 1 : false);
}

function parseRateLimitStore(value, isProduction) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (raw === "memory" || raw === "firestore") return raw;
  return isProduction ? "firestore" : "memory";
}

/**
 * Konfigurasi dibaca sekali saat start. Semua kredensial berasal dari environment,
 * tidak pernah dari source code atau request klien.
 */
export function loadConfig(env = process.env) {
  const isProduction = env.NODE_ENV === "production" || Boolean(env.VERCEL);
  return {
    isProduction,
    port: intEnv(env.PORT, 3000, 1, 65535),
    allowedOrigins: parseOrigins(env.DOCKKEY_ALLOWED_ORIGINS),
    maxBodyBytes: intEnv(env.API_MAX_BODY_BYTES, 5 * 1024 * 1024, 1024, 20 * 1024 * 1024),
    requestTimeoutMs: intEnv(env.API_REQUEST_TIMEOUT_MS, 240000, 5000, 300000),
    rateLimitWindowSeconds: intEnv(env.RATE_LIMIT_WINDOW_SECONDS, 60, 1, 3600),
    rateLimitMaxRequests: intEnv(env.RATE_LIMIT_MAX_REQUESTS, 60, 1, 1000),
    rateLimitStore: parseRateLimitStore(env.RATE_LIMIT_STORE, isProduction),
    trustProxy: parseTrustProxy(env.DOCKKEY_TRUST_PROXY, isProduction),
    quotaTimezone: QUOTA_TIMEZONE,
    defaultPlan: DEFAULT_PLAN,
    defaultQuotas: DEFAULT_QUOTAS,
    firebase: {
      projectId: env.FIREBASE_PROJECT_ID || "",
      clientEmail: env.FIREBASE_CLIENT_EMAIL || "",
      privateKey: (env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
      serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON || "",
      applicationCredentials: env.GOOGLE_APPLICATION_CREDENTIALS || ""
    },
    providers: {
      amApiKey: env.AM_API_KEY || "",
      amApiBaseUrl: env.AM_API_BASE_URL || "https://am-api-service.vercel.app",
      amTimeoutMs: intEnv(env.AM_API_TIMEOUT_MS, 20000, 1000, 60000),
      apipediaApi: env.APIPEDIA_API || "",
      apipediaApiUrl: env.APIPEDIA_API_URL || "https://api.apipedia.id",
      fastsaverApiKey: env.FASTSAVER_API_KEY || env.FASTSEVER_API || "",
      fastsaverApiUrl: env.FASTSAVER_API_URL || "https://api.fastsaver.io",
      interapiApiKey: env.INTERAPI_API_KEY || "",
      interapiApiUrl: env.INTERAPI_API_URL || "https://api.interapi.dev",
      mediaTimeoutMs: intEnv(env.MEDIA_PROVIDER_TIMEOUT_MS, 60000, 5000, 120000),
      cutoutLabsApi: env.CUOUTLABS_API || "",
      cutoutLabsApiUrl: env.CUOUTLABS_API_URL || "https://api.cutoutlabs.com",
      useknockoutApi: env.USEKNOCKOUT_API || "",
      useknockoutApiUrl: env.USEKNOCKOUT_API_URL || "https://useknockout--api.modal.run",
      iloveId: env.ILOVE_ID || "",
      iloveToken: env.ILOVE_TOKEN || "",
      iloveApiUrl: env.ILOVE_API_URL || "https://api.ilovepdf.com",
      iloveTimeoutMs: intEnv(env.ILOVE_TIMEOUT_MS, 90000, 5000, 180000),
      removeBgMaxBytes: intEnv(env.REMOVEBG_MAX_IMAGE_BYTES, 3_000_000, 65536, 10_000_000),
      removeBgTimeoutMs: intEnv(env.REMOVEBG_TIMEOUT_MS, 60000, 5000, 120000),
      presetCommentTimeoutMs: intEnv(env.PRESET_COMMENT_TIMEOUT_MS, 15000, 1000, 30000)
    }
  };
}

export function requireProviderConfig(condition, message) {
  if (!condition) throw new AppError(503, "PROVIDER_NOT_CONFIGURED", message);
}
