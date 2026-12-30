import { createHash } from "node:crypto";
import { AppError } from "./error-handler.js";

const MAX_MEMORY_KEYS = 10_000;

export function windowStartFor(now, windowMs) {
  return Math.floor(now / windowMs) * windowMs;
}

/** Store lokal berbatas ukuran untuk pengembangan, pengujian, dan fallback darurat. */
export function createMemoryRateLimitStore({ maxKeys = MAX_MEMORY_KEYS } = {}) {
  const buckets = new Map();

  return {
    kind: "memory",
    hit({ key, windowStart, windowMs, now }) {
      const mapKey = `${key}:${windowStart}`;
      const existing = buckets.get(mapKey);
      if (existing) {
        existing.count += 1;
        return { count: existing.count, resetAt: existing.resetAt };
      }

      if (buckets.size >= maxKeys) {
        for (const [bucketKey, entry] of buckets) {
          if (entry.resetAt <= now) buckets.delete(bucketKey);
        }
        if (buckets.size >= maxKeys) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined) buckets.delete(oldest);
        }
      }

      const resetAt = windowStart + windowMs;
      buckets.set(mapKey, { count: 1, resetAt });
      return { count: 1, resetAt };
    }
  };
}

function hashKey(key) {
  return createHash("sha256").update(key).digest("hex").slice(0, 40);
}

/**
 * Store terpusat lintas instance Vercel memakai transaksi Firestore.
 * Dokumen rate_limits/{windowStart}_{hash} hanya diakses Admin SDK.
 */
export function createFirestoreRateLimitStore({
  db,
  FieldValue,
  collectionName = "rate_limits"
}) {
  return {
    kind: "firestore",
    async hit({ key, windowStart, windowMs }) {
      const docId = `${windowStart}_${hashKey(key)}`;
      const ref = db.collection(collectionName).doc(docId);
      const resetAt = windowStart + windowMs;

      return db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) {
          tx.set(ref, {
            count: 1,
            windowStart,
            resetAtMs: resetAt,
            expireAt: new Date(resetAt),
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp()
          });
          return { count: 1, resetAt };
        }
        const count = (Number(snap.data()?.count) || 0) + 1;
        tx.update(ref, {
          count,
          updatedAt: FieldValue.serverTimestamp()
        });
        return { count, resetAt };
      });
    }
  };
}

/**
 * Rate limiter fixed window. Pada produksi store Firestore dipakai lintas instance;
 * bila store terpusat gagal, fallback memori per instance menjaga API tetap hidup.
 * Kuota harian tetap ditegakkan di transaksi Firestore terpisah.
 */
export function createRateLimiter({
  windowSeconds = 60,
  maxRequests = 60,
  store,
  fallbackStore
} = {}) {
  const windowMs = windowSeconds * 1000;
  const primary = store ?? createMemoryRateLimitStore();
  const secondary = fallbackStore ?? (primary.kind === "memory" ? null : createMemoryRateLimitStore());
  let fallbackLogged = false;

  return function rateLimit(req, res, next) {
    const now = Date.now();
    const uid = req.auth?.uid ?? "anon";
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${uid}:${ip}`;
    const windowStart = windowStartFor(now, windowMs);
    const input = { key, windowStart, windowMs, now };

    const primaryAttempt = Promise.resolve().then(() => primary.hit(input));
    const counting = secondary
      ? primaryAttempt
        .then((result) => {
          fallbackLogged = false;
          return result;
        })
        .catch((error) => {
          if (!fallbackLogged) {
            console.error(`[rate-limit] store terpusat gagal, memakai fallback memori: ${error?.message ?? "unknown"}`);
            fallbackLogged = true;
          }
          return secondary.hit(input);
        })
      : primaryAttempt;

    counting
      .then(({ count, resetAt }) => {
        if (count > maxRequests) {
          const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1000));
          if (typeof res?.setHeader === "function") {
            res.setHeader("Retry-After", String(retryAfter));
          }
          return next(new AppError(
            429,
            "RATE_LIMITED",
            "Terlalu banyak permintaan. Coba lagi sebentar.",
            { retryAfter }
          ));
        }
        return next();
      })
      .catch(next);
  };
}
