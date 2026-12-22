import cors from "cors";

export function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  next();
}

/**
 * CORS berdasarkan allow-list. Di produksi, origin kosong berarti tidak ada
 * browser origin yang diizinkan (permintaan datang dari aplikasi native).
 */
export function corsMiddleware(config) {
  const allowed = new Set(config.allowedOrigins);
  return cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allowed.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Accept", "Authorization", "Idempotency-Key", "X-Request-Id"],
    maxAge: 600
  });
}
