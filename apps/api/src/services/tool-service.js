import { randomUUID } from "node:crypto";
import { AppError } from "../middleware/error-handler.js";
import { TOOL_IDS } from "../config/env.js";

const TOOL_TIMEOUT_MS = {
  alight_motion: 30000,
  media_downloader: 200000,
  remove_bg: 90000,
  am_tiktok_preset: 200000
};

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

export function resolveRequestId(req) {
  const candidate = req.get("Idempotency-Key") || req.validated?.requestId || "";
  if (!candidate) return randomUUID();
  if (!REQUEST_ID_RE.test(candidate)) {
    throw new AppError(400, "INVALID_REQUEST_ID", "Request ID tidak valid.");
  }
  return candidate;
}

/** Hasil JSON kecil disimpan utuh agar permintaan ulang mengembalikan kontrak data yang sama. */
function resultSummary(toolId, result) {
  // Hasil remove_bg memuat data biner gambar, jadi tidak disimpan di idempotency.
  // Permintaan duplikat mengembalikan 409 agar klien membuat requestId baru.
  if (toolId === "remove_bg") return null;
  return result ?? null;
}

export function createToolService({ quotaEngine, providers, withTimeout, maxTimeoutMs }) {
  return async function runTool({ uid, plan, toolId, requestId, input, now = new Date() }) {
    if (!TOOL_IDS.includes(toolId)) {
      throw new AppError(400, "UNKNOWN_TOOL", "Alat tidak dikenali.");
    }
    const provider = providers[toolId];
    if (typeof provider !== "function") {
      throw new AppError(503, "PROVIDER_NOT_CONFIGURED", "Layanan alat belum tersedia di server.");
    }

    const reservation = await quotaEngine.reserve({ uid, plan, toolId, requestId, now });
    if (reservation.duplicate) {
      if (reservation.result) {
        return { data: reservation.result, meta: { duplicate: true, quota: reservation.view } };
      }
      throw new AppError(409, "DUPLICATE_REQUEST", "Permintaan ini sudah diproses. Buat permintaan baru untuk mengulang.", {
        duplicate: true,
        quota: reservation.view
      });
    }

    try {
      const toolTimeoutMs = Math.min(
        TOOL_TIMEOUT_MS[toolId] ?? 120000,
        Number.isFinite(maxTimeoutMs) ? maxTimeoutMs : Number.MAX_SAFE_INTEGER
      );
      const result = await withTimeout(provider(input), toolTimeoutMs);
      await quotaEngine.commit({ uid, toolId, requestId, result: resultSummary(toolId, result) });
      const quota = await quotaEngine.getSnapshot(uid, plan, now);
      return { data: result, meta: { quota } };
    } catch (error) {
      // Kegagalan penyedia internal tidak boleh mengonsumsi kuota.
      await quotaEngine.refund({ uid, toolId, requestId }).catch((refundError) => {
        console.error(`[quota] refund gagal untuk ${toolId}: ${refundError?.message ?? "unknown"}`);
      });
      throw error;
    }
  };
}
