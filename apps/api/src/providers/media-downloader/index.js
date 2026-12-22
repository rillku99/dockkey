import { AppError } from "../../middleware/error-handler.js";
import { requireProviderConfig } from "../../config/env.js";
import { fetchProvider, record, str } from "../http-client.js";
import { normalizeMediaUrl } from "./url-validator.js";
import {
  mapAPIPedia, mapFastSaverFetch, mapFastSaverYoutube, mapInterAPI,
  sanitizeWorkerInfo, shouldFailover
} from "./mappers.js";

function failure(status, detail) {
  if (status === 404) return { failover: true, code: "MEDIA_NOT_FOUND", message: "Konten tidak ditemukan di provider ini." };
  if (status === 402 || status === 429) return { failover: true, code: "PROVIDER_LIMIT", message: "Kuota provider habis. Mencoba cadangan." };
  if (status >= 500) return { failover: true, code: "PROVIDER_UNAVAILABLE", message: "Provider sedang gangguan. Mencoba cadangan." };
  return { failover: true, code: "MEDIA_UNSUPPORTED", message: "Konten tidak dapat diproses provider ini. Mencoba cadangan." };
}

async function callProvider(url, { method = "GET", header, apiKey, body, timeoutMs }) {
  let result;
  try {
    result = await fetchProvider(url, {
      method,
      timeoutMs,
      headers: { [header]: apiKey, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (error) {
    return {
      ok: false,
      failover: true,
      code: error?.code === "PROVIDER_TIMEOUT" ? "PROVIDER_TIMEOUT" : "PROVIDER_NETWORK",
      message: error?.message || "Gangguan jaringan ke penyedia."
    };
  }
  if (!result.ok) {
    const r = record(result.json);
    const detail = str(r.detail) || str(r.message) || "";
    const mapped = failure(result.status, detail);
    return { ok: false, failover: mapped.failover || shouldFailover(result.status, detail), code: mapped.code, message: detail || mapped.message };
  }
  return { ok: true, json: result.json };
}

function makeChain(cfg) {
  const timeoutMs = cfg.mediaTimeoutMs;
  const base = {
    apipedia: cfg.apipediaApiUrl.replace(/\/+$/, ""),
    fastsaver: cfg.fastsaverApiUrl.replace(/\/+$/, ""),
    interapi: cfg.interapiApiUrl.replace(/\/+$/, "")
  };

  return {
    apipedia(platform, url) {
      if (!cfg.apipediaApi) return { ok: false, failover: true, code: "NOT_CONFIGURED", message: "APIPedia belum dikonfigurasi." };
      return callProvider(`${base.apipedia}/v1/dl/${platform}/fetch`, {
        method: "POST",
        header: "Authorization",
        apiKey: `Bearer ${cfg.apipediaApi}`,
        body: { url },
        timeoutMs
      }).then((res) => {
        if (!res.ok) return res;
        try {
          return { ok: true, info: sanitizeWorkerInfo(mapAPIPedia(res.json, platform)) };
        } catch (error) {
          return { ok: false, failover: true, code: "BAD_RESPONSE", message: error.message };
        }
      });
    },
    fastsaver(platform, url, quality) {
      if (platform === "instagram") return { ok: false, failover: true, code: "NOT_CONFIGURED", message: "FastSaver tidak mendukung Instagram." };
      if (!cfg.fastsaverApiKey) return { ok: false, failover: true, code: "NOT_CONFIGURED", message: "FastSaver belum dikonfigurasi." };
      const isYoutube = platform === "youtube";
      const endpoint = isYoutube
        ? `${base.fastsaver}/v1/youtube/download`
        : `${base.fastsaver}/v1/fetch?url=${encodeURIComponent(url)}`;
      return callProvider(endpoint, {
        method: isYoutube ? "POST" : "GET",
        header: "X-Api-Key",
        apiKey: cfg.fastsaverApiKey,
        body: isYoutube ? { url, format: quality || "1080p" } : undefined,
        timeoutMs
      }).then((res) => {
        if (!res.ok) return res;
        try {
          const info = isYoutube ? mapFastSaverYoutube(res.json) : mapFastSaverFetch(res.json, "tiktok");
          return { ok: true, info: sanitizeWorkerInfo(info) };
        } catch (error) {
          return { ok: false, failover: true, code: "BAD_RESPONSE", message: error.message };
        }
      });
    },
    interapi(platform, url) {
      if (platform === "instagram") return { ok: false, failover: true, code: "NOT_CONFIGURED", message: "InterAPI tidak mendukung Instagram." };
      if (!cfg.interapiApiKey) return { ok: false, failover: true, code: "NOT_CONFIGURED", message: "InterAPI belum dikonfigurasi." };
      const endpoint = platform === "youtube" ? "youtube" : "tiktok";
      return callProvider(`${base.interapi}/api/v1/${endpoint}?url=${encodeURIComponent(url)}`, {
        header: "X-API-Key",
        apiKey: cfg.interapiApiKey,
        timeoutMs
      }).then((res) => {
        if (!res.ok) return res;
        try {
          return { ok: true, info: sanitizeWorkerInfo(mapInterAPI(res.json, platform)) };
        } catch (error) {
          return { ok: false, failover: true, code: "BAD_RESPONSE", message: error.message };
        }
      });
    }
  };
}

/**
 * Rantai penyedia terverifikasi: APIPedia -> FastSaver -> InterAPI.
 * Instagram hanya melalui APIPedia. Kunci penyedia tidak pernah ke klien.
 */
export function createMediaDownloaderProvider(config) {
  const cfg = config.providers;
  const chain = makeChain(cfg);

  return async function resolveMedia({ url, quality }) {
    const { platform, url: normalized } = normalizeMediaUrl(url);
    const hasAny = Boolean(cfg.apipediaApi || cfg.fastsaverApiKey || cfg.interapiApiKey);
    if (platform === "instagram" ? !cfg.apipediaApi : !hasAny) {
      throw new AppError(503, "PROVIDER_NOT_CONFIGURED", "Belum ada penyedia media yang dikonfigurasi di server.");
    }

    const names = platform === "instagram"
      ? ["apipedia"]
      : ["apipedia", "fastsaver", "interapi"];
    const failures = [];
    let notFound = 0;

    for (const name of names) {
      const result = await chain[name](platform, normalized, quality);
      if (result.ok) return { ...result.info, provider: name };
      failures.push(`${name}: ${result.message}`);
      if (result.code === "MEDIA_NOT_FOUND") notFound++;
    }

    // Detail kegagalan hanya untuk log server, bukan respons klien.
    console.warn(`[media] semua penyedia gagal untuk ${platform}: ${failures.join(" | ")}`);
    if (notFound === names.length) {
      throw new AppError(404, "MEDIA_NOT_FOUND", "Konten tidak ditemukan atau sudah dihapus.");
    }
    const gated = failures.some((entry) => /logged-out|login|download\.failed/i.test(entry));
    throw new AppError(
      422,
      gated ? "MEDIA_GATED" : "ALL_PROVIDERS_FAILED",
      gated
        ? "Video ini belum bisa diambil otomatis. Biasanya karena pembatasan usia/daerah. Coba video lain atau ulangi beberapa saat lagi."
        : "Konten belum bisa diambil saat ini. Pastikan video publik, lalu coba lagi beberapa saat."
    );
  };
}
