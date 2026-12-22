import { DEFAULT_PLAN, QUOTA_TIMEZONE, TOOL_IDS } from "../config/env.js";

const FALLBACK_LIMITS = {
  alight_motion: { limit: 3, unit: "operation", label: "Alight Motion Premium" },
  media_downloader: { limit: 10, unit: "job", label: "Media Downloader" },
  remove_bg: { limit: 5, unit: "image", label: "Remove Background" },
  am_tiktok_preset: { limit: 5, unit: "lookup", label: "AM TikTok Preset" }
};

let cached = null;
let cachedAt = 0;
const CACHE_TTL_MS = 60_000;

function defaultPolicies() {
  return {
    plan: DEFAULT_PLAN,
    timezone: QUOTA_TIMEZONE,
    tools: { ...FALLBACK_LIMITS },
    source: "central_config"
  };
}

/**
 * Batas kuota dibaca dari system_config/tool_quotas (Firestore).
 * Jika dokumen belum ada, fallback ke konfigurasi terpusat yang sama dengan
 * .env.example. Tidak ada angka kuota yang di-hardcode di route atau controller.
 */
export async function getQuotaPolicies(db, { forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cached && now - cachedAt < CACHE_TTL_MS) return cached;

  let policies = defaultPolicies();
  try {
    const snap = await db.collection("system_config").doc("tool_quotas").get();
    if (snap.exists) {
      const data = snap.data();
      const configured = data?.tools && typeof data.tools === "object" ? data.tools : {};
      const tools = {};
      for (const toolId of TOOL_IDS) {
        const entry = configured[toolId];
        const fallback = FALLBACK_LIMITS[toolId];
        const limit = Number(entry?.limit);
        tools[toolId] = {
          limit: Number.isInteger(limit) && limit > 0 ? limit : fallback.limit,
          unit: typeof entry?.unit === "string" && entry.unit ? entry.unit : fallback.unit,
          label: typeof entry?.label === "string" && entry.label ? entry.label : fallback.label
        };
      }
      policies = {
        plan: data?.plan === "free" ? "free" : DEFAULT_PLAN,
        timezone: typeof data?.timezone === "string" ? data.timezone : QUOTA_TIMEZONE,
        tools,
        source: "firestore"
      };
    }
  } catch (error) {
    console.warn(`[quota] gagal membaca system_config/tool_quotas, memakai konfigurasi pusat: ${error?.message ?? "unknown"}`);
  }

  cached = policies;
  cachedAt = now;
  return policies;
}

export function resetPolicyCache() {
  cached = null;
  cachedAt = 0;
}
