import { AppError, sendOk } from "../middleware/error-handler.js";
import { mapTokenVerificationError } from "../middleware/auth.js";

/** Verifikasi Firebase ID token, lalu ambil/buat profil Firestore berdasarkan UID. */
export function createAuthController({ verifyIdToken, revokeRefreshTokens, userService, quotaEngine }) {
  return {
    async google(req, res, next) {
      try {
        const decoded = await verifyIdToken(req.validated.idToken, true);
        if (decoded.firebase?.sign_in_provider !== "google.com") {
          throw new AppError(401, "GOOGLE_SIGN_IN_REQUIRED", "Masuk dengan Google wajib untuk menggunakan DockKey.");
        }
        const user = await userService.getOrCreateProfile(decoded.uid, {
          name: decoded.name,
          email: decoded.email,
          picture: decoded.picture
        });
        const [settings, quota] = await Promise.all([
          userService.getSettings(decoded.uid),
          quotaEngine.getSnapshot(decoded.uid, user.plan)
        ]);
        return sendOk(res, { user, settings, quota }, { authMethod: "firebase_google" });
      } catch (error) {
        return next(mapTokenVerificationError(error));
      }
    },

    async logout(req, res, next) {
      try {
        await revokeRefreshTokens(req.auth.uid);
        return sendOk(res, { signedOut: true });
      } catch (error) {
        return next(error);
      }
    },

    async me(req, res, next) {
      try {
        const user = await userService.getProfile(req.auth.uid);
        const [settings, quota] = await Promise.all([
          userService.getSettings(req.auth.uid),
          quotaEngine.getSnapshot(req.auth.uid, user.plan)
        ]);
        return sendOk(res, { user, settings, quota });
      } catch (error) {
        return next(error);
      }
    }
  };
}
