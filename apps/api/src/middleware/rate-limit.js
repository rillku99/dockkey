import { AppError } from "./error-handler.js";

/**
 * Rate limiter berbasis memori per proses (fixed window).
 * Catatan: pada deployment multi-instance (Vercel), setiap instance memiliki
 * counter sendiri. Untuk perlindungan global lintas instance, ganti store
 * dengan backend terpusat. Kuota harian tetap sepenuhnya di Firestore transaksi.
 */
export function createRateLimiter({ windowSeconds = 60, maxRequests = 60 } = {}) {
  const buckets = new Map();
  const windowMs = windowSeconds * 1000;

  return function rateLimit(req, _res, next) {
    const now = Date.now();
    const uid = req.auth?.uid ?? "anon";
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${uid}:${ip}`;
    const entry = buckets.get(key);

    if (!entry || now >= entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 10000) {
        for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
      }
      return next();
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return next(
        new AppError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Coba lagi sebentar.", { retryAfter })
      );
    }
    return next();
  };
}
