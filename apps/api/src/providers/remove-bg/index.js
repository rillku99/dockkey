import { AppError } from "../../middleware/error-handler.js";
import { requireProviderConfig } from "../../config/env.js";
import { fetchProvider } from "../http-client.js";
import { runIloveRemoveBackground, IloveError } from "./ilove.js";

const IMAGE_MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

function mimeFromName(name) {
  if (!name) return undefined;
  const ext = name.toLowerCase().split(".").pop();
  return ext ? IMAGE_MIME[ext] : undefined;
}

class ProviderStepError extends Error {
  constructor(status, code, message, failover = false) {
    super(message);
    this.name = "ProviderStepError";
    this.status = status;
    this.code = code;
    this.failover = failover;
  }
}

export function decodeImagePayload(image, filename, maxBytes) {
  if (typeof image !== "string" || !image.trim()) {
    throw new AppError(422, "IMAGE_REQUIRED", "Gambar belum dikirim.");
  }
  let mime = mimeFromName(filename);
  let base64 = image.trim();
  const dataUrl = /^data:([a-z0-9.+/-]+);base64,(.+)$/i.exec(base64);
  if (dataUrl) {
    const declared = dataUrl[1].toLowerCase();
    if (!Object.values(IMAGE_MIME).includes(declared)) {
      throw new AppError(422, "INVALID_IMAGE_FORMAT", "Format gambar harus PNG, JPG, atau WebP.");
    }
    mime = declared;
    base64 = dataUrl[2];
  }
  if (!mime) mime = "image/jpeg";
  if (!/^[A-Za-z0-9+/=\s]+$/.test(base64)) throw new AppError(422, "INVALID_IMAGE_DATA", "Data gambar tidak valid.");
  const bytes = Buffer.from(base64.replace(/\s+/g, ""), "base64");
  if (bytes.length === 0) throw new AppError(422, "INVALID_IMAGE_DATA", "Data gambar kosong.");
  if (bytes.length > maxBytes) {
    throw new AppError(413, "IMAGE_TOO_LARGE", `Ukuran gambar melebihi batas ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }
  const safeName = (filename ?? "gambar").replace(/[^A-Za-z0-9._-]/g, "_").slice(-80) || "gambar";
  return { bytes, mime, filename: safeName };
}

function readPngResponse(contentType, bytes) {
  const type = (contentType || "").toLowerCase();
  if (type.includes("application/json")) {
    let parsed;
    try {
      parsed = JSON.parse(Buffer.from(bytes).toString("utf8"));
    } catch {
      throw new ProviderStepError(502, "BAD_RESPONSE", "Respons provider tidak valid.", true);
    }
    const r = parsed && typeof parsed === "object" ? parsed : {};
    const data = r.data && typeof r.data === "object" ? r.data : {};
    const b64 = data.result_b64 ?? data.image_base64 ?? r.result_b64 ?? r.image_base64;
    if (typeof b64 !== "string" || !b64) {
      throw new ProviderStepError(502, "NO_RESULT", "Provider tidak mengembalikan gambar.", true);
    }
    return b64;
  }
  if (!type.startsWith("image/")) {
    throw new ProviderStepError(502, "BAD_RESPONSE", "Provider mengembalikan tipe yang tidak dikenal.", true);
  }
  return Buffer.from(bytes).toString("base64");
}

function mapFailure(status) {
  if (status === 401 || status === 403) return new ProviderStepError(502, "PROVIDER_AUTH", "Kredensial penyedia ditolak.", false);
  if (status === 402 || status === 429) return new ProviderStepError(503, "PROVIDER_LIMIT", "Kuota penyedia habis.", true);
  if (status >= 500) return new ProviderStepError(502, "PROVIDER_UNAVAILABLE", "Penyedia sedang gangguan.", true);
  if (status === 400 || status === 413 || status === 422) return new ProviderStepError(422, "IMAGE_REJECTED", "Gambar tidak dapat diproses. Coba gambar lain.", false);
  return new ProviderStepError(502, "PROVIDER_ERROR", "Penyedia gagal memproses gambar.", false);
}

function buildForm(bytes, mime, filename, kind) {
  const form = new FormData();
  if (kind === "cutout") {
    form.append("image_file", new Blob([new Uint8Array(bytes)], { type: mime }), filename);
    form.append("size", "auto");
    form.append("format", "png");
  } else {
    form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), filename);
    form.append("format", "png");
  }
  return form;
}

async function postForm(url, headers, form, timeoutMs) {
  let response;
  try {
    response = await fetchProvider(url, { method: "POST", headers, body: form, timeoutMs });
  } catch (error) {
    if (error?.code === "PROVIDER_TIMEOUT") {
      throw new ProviderStepError(504, "PROVIDER_TIMEOUT", "Penyedia melebihi batas waktu.", true);
    }
    throw new ProviderStepError(502, "PROVIDER_NETWORK", "Tidak dapat terhubung ke penyedia.", true);
  }
  if (!response.ok) throw mapFailure(response.status);
  return readPngResponse(response.contentType, response.bytes);
}

/** Rantai terverifikasi: Cutout Labs -> useknockout -> iLoveAPI. */
export function createRemoveBgProvider(config) {
  const cfg = config.providers;
  const iloveReady = Boolean(String(cfg.iloveId || "").trim().replace(/\.+$/, "") && cfg.iloveToken);

  return async function removeBackground({ image, filename }) {
    requireProviderConfig(
      Boolean(cfg.cutoutLabsApi || cfg.useknockoutApi || iloveReady),
      "Belum ada penyedia remove background yang dikonfigurasi di server."
    );
    const decoded = decodeImagePayload(image, filename, cfg.removeBgMaxBytes);
    const steps = [];

    if (cfg.cutoutLabsApi) {
      steps.push({
        name: "CutoutLabs",
        async run() {
          const url = `${cfg.cutoutLabsApiUrl.replace(/\/+$/, "")}/v1.0/removebg`;
          return postForm(url, { "X-Api-Key": cfg.cutoutLabsApi, Accept: "application/json" },
            buildForm(decoded.bytes, decoded.mime, decoded.filename, "cutout"), cfg.removeBgTimeoutMs);
        }
      });
    }
    if (cfg.useknockoutApi) {
      steps.push({
        name: "useknockout",
        async run() {
          const url = `${cfg.useknockoutApiUrl.replace(/\/+$/, "")}/remove`;
          return postForm(url, { Authorization: `Bearer ${cfg.useknockoutApi}` },
            buildForm(decoded.bytes, decoded.mime, decoded.filename, "knockout"), cfg.removeBgTimeoutMs);
        }
      });
    }
    if (iloveReady) {
      steps.push({
        name: "iLoveAPI",
        async run() {
          const result = await runIloveRemoveBackground(cfg, decoded);
          return result.bytes;
        }
      });
    }

    let lastError;
    for (const step of steps) {
      try {
        const resultImage = await step.run();
        if (!resultImage) throw new ProviderStepError(502, "NO_RESULT", "Penyedia tidak mengirim gambar.", true);
        return {
          image: resultImage,
          bytes: Buffer.byteLength(resultImage, "base64"),
          format: "png",
          provider: step.name
        };
      } catch (error) {
        const err = error instanceof IloveError
          ? new ProviderStepError(error.status, error.code, error.message, error.failover)
          : error;
        lastError = err;
        if (!(err instanceof ProviderStepError) || !err.failover) {
          throw new AppError(err.status || 502, err.code, err.message);
        }
      }
    }
    throw new AppError(502, "ALL_PROVIDERS_FAILED", "Semua penyedia remove background gagal.",
      lastError ? { reason: lastError.code } : undefined);
  };
}
