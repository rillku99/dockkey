import { AppError } from "../middleware/error-handler.js";

export class ProviderError extends AppError {
  constructor(status, code, message, meta = undefined) {
    super(status, code, message, meta);
    this.name = "ProviderError";
  }
}

/**
 * Fetch dengan timeout dan redirect diblokir. Respons selalu dibaca sebagai
 * teks/JSON terkontrol, dan detail penyedia tidak pernah diteruskan mentah.
 */
export async function fetchProvider(url, { method = "GET", headers = {}, body, timeoutMs = 30000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: { Accept: "application/json", ...headers },
      body,
      signal: controller.signal,
      redirect: "error"
    });
    const bytes = new Uint8Array(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") || "";
    let json = null;
    if (contentType.includes("json")) {
      try {
        json = JSON.parse(Buffer.from(bytes).toString("utf8"));
      } catch {
        json = null;
      }
    }
    return { status: response.status, ok: response.ok, contentType, bytes, json };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new ProviderError(504, "PROVIDER_TIMEOUT", "Penyedia melebihi batas waktu. Coba lagi nanti.");
    }
    throw new ProviderError(502, "PROVIDER_NETWORK", "Tidak dapat terhubung ke penyedia. Coba lagi nanti.");
  } finally {
    clearTimeout(timer);
  }
}

export function record(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export function str(value) {
  return typeof value === "string" ? value.trim() : "";
}
