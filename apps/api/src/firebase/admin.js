import { getApps, initializeApp, cert, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldPath, FieldValue } from "firebase-admin/firestore";
import { AppError } from "../middleware/error-handler.js";

let initialized = false;
let initError = null;

function credentialFromConfig(config) {
  const fb = config.firebase;
  if (fb.serviceAccountJson) {
    try {
      return cert(JSON.parse(fb.serviceAccountJson));
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON bukan JSON yang valid.");
    }
  }
  if (fb.projectId && fb.clientEmail && fb.privateKey) {
    return cert({
      projectId: fb.projectId,
      clientEmail: fb.clientEmail,
      privateKey: fb.privateKey
    });
  }
  if (fb.applicationCredentials) {
    return applicationDefault();
  }
  return null;
}

/** Inisialisasi Admin SDK hanya di server. Gagal tertutup bila kredensial absen. */
export function initFirebase(config) {
  if (initialized) return;
  let credential;
  try {
    credential = credentialFromConfig(config);
  } catch (error) {
    initError = new AppError(
      503,
      "FIREBASE_NOT_CONFIGURED",
      "Firebase Admin belum dikonfigurasi dengan benar di server."
    );
    console.error(`[firebase] konfigurasi gagal: ${error?.message ?? "unknown"}`);
    throw initError;
  }
  if (!credential) {
    initError = new AppError(
      503,
      "FIREBASE_NOT_CONFIGURED",
      "Firebase Admin belum dikonfigurasi di server."
    );
    throw initError;
  }
  try {
    if (getApps().length === 0) {
      initializeApp({
        credential,
        ...(config.firebase.projectId ? { projectId: config.firebase.projectId } : {})
      });
    }
    initialized = true;
  } catch (error) {
    initError = new AppError(
      503,
      "FIREBASE_NOT_CONFIGURED",
      "Firebase Admin tidak dapat diinisialisasi."
    );
    console.error(`[firebase] inisialisasi gagal: ${error?.message ?? "unknown"}`);
    throw initError;
  }
}

export function getFirebaseServices(config) {
  if (!initialized) initFirebase(config);
  if (initError) throw initError;
  return {
    auth: getAuth(),
    db: getFirestore(),
    FieldPath,
    FieldValue
  };
}

/**
 * Pembungkus verifikasi token yang aman dipakai middleware dan controller auth.
 * `checkRevoked = true` memeriksa pencabutan sesi melalui Admin SDK.
 */
export function createTokenVerifier(config) {
  return {
    async verifyIdToken(idToken, checkRevoked = true) {
      const { auth } = getFirebaseServices(config);
      return auth.verifyIdToken(idToken, checkRevoked);
    }
  };
}
