import { AppError } from "./error-handler.js";

function bearerToken(req) {
  const header = req.get("authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function mapTokenVerificationError(error) {
  if (error instanceof AppError) return error;
  const code = error?.code || "";
  if (
    code === "auth/id-token-expired" ||
    code === "auth/argument-error" ||
    code === "auth/invalid-id-token" ||
    code === "auth/id-token-revoked" ||
    code === "auth/user-not-found" ||
    code === "auth/user-disabled"
  ) {
    return new AppError(401, "SESSION_EXPIRED", "Sesi berakhir atau tidak valid. Silakan masuk lagi.");
  }
  console.error(`[auth] verifikasi gagal: ${code || error?.name || "unknown"}`);
  return new AppError(401, "SESSION_INVALID", "Sesi tidak valid. Silakan masuk lagi.");
}

/**
 * Verifikasi Firebase ID Token melalui Firebase Admin SDK.
 * `checkRevoked = true` memastikan token dari sesi yang di-revoke ditolak.
 * UID berasal dari token terverifikasi, bukan dari body klien.
 */
export function createAuthMiddleware({ verifyIdToken, requireGoogleProvider = true }) {
  return async function requireAuth(req, _res, next) {
    try {
      const idToken = bearerToken(req);
      if (!idToken) {
        throw new AppError(401, "AUTH_REQUIRED", "Silakan masuk dengan Google terlebih dahulu.");
      }
      if (typeof verifyIdToken !== "function") {
        throw new AppError(503, "AUTH_UNAVAILABLE", "Layanan autentikasi belum dikonfigurasi di server.");
      }

      let decoded;
      try {
        decoded = await verifyIdToken(idToken, true);
      } catch (error) {
        throw mapTokenVerificationError(error);
      }

      if (requireGoogleProvider && decoded.firebase?.sign_in_provider !== "google.com") {
        throw new AppError(401, "GOOGLE_SIGN_IN_REQUIRED", "Masuk dengan Google wajib untuk menggunakan DockKey.");
      }
      if (!decoded.uid) {
        throw new AppError(401, "SESSION_INVALID", "Sesi tidak valid. Silakan masuk lagi.");
      }

      req.auth = {
        uid: decoded.uid,
        email: decoded.email || null,
        name: decoded.name || null,
        picture: decoded.picture || null,
        signInProvider: decoded.firebase?.sign_in_provider || null,
        authTime: decoded.auth_time || null
      };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
