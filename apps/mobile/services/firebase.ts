import { getAuth, GoogleAuthProvider, signInWithCredential, signOut as firebaseSignOut } from "@react-native-firebase/auth";
import { GoogleSignin } from "@react-native-google-signin/google-signin";

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || "";
let configured = false;

function configure(): void {
  if (configured) return;
  if (!WEB_CLIENT_ID) {
    throw new Error("EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID belum diatur.");
  }
  GoogleSignin.configure({
    webClientId: WEB_CLIENT_ID,
    offlineAccess: false,
    scopes: ["profile", "email"]
  });
  configured = true;
}

export class GoogleAuthError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = "GoogleAuthError";
  }
}

function mapError(error: unknown): GoogleAuthError {
  const code = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code)
    : undefined;
  if (code === "SIGN_IN_CANCELLED" || code === "12501") {
    return new GoogleAuthError("Masuk dengan Google dibatalkan.", code);
  }
  if (code === "PLAY_SERVICES_NOT_AVAILABLE") {
    return new GoogleAuthError("Google Play Services tidak tersedia di perangkat ini.", code);
  }
  if (code === "10" || code === "DEVELOPER_ERROR" || code === "auth/operation-not-allowed") {
    return new GoogleAuthError(
      "Google menolak login. Pastikan OAuth Android dan Firebase Authentication sudah diaktifkan untuk com.dockkey.app.",
      code
    );
  }
  if (code === "auth/network-request-failed") {
    return new GoogleAuthError("Tidak dapat terhubung ke Firebase. Periksa koneksi internet.", code);
  }
  return new GoogleAuthError("Masuk dengan Google gagal. Coba lagi.", code);
}

/**
 * Alur tunggal: Google Sign-In -> Firebase Authentication -> Firebase ID Token.
 * Backend memverifikasi ID token ini melalui Admin SDK. Tidak ada verifikasi
 * Google kedua di sisi backend.
 */
export async function signInWithGoogleFirebase(): Promise<string> {
  try {
    configure();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await GoogleSignin.signIn();
    const googleIdToken = result?.type === "success" ? result.data.idToken : null;
    if (!googleIdToken) {
      throw new GoogleAuthError("Google tidak mengirim ID token. Coba lagi.", "NO_ID_TOKEN");
    }

    const credential = GoogleAuthProvider.credential(googleIdToken);
    const userCredential = await signInWithCredential(getAuth(), credential);
    const firebaseIdToken = await userCredential.user.getIdToken();
    if (!firebaseIdToken) {
      throw new GoogleAuthError("Firebase tidak mengirim token sesi. Coba lagi.", "NO_FIREBASE_TOKEN");
    }
    return firebaseIdToken;
  } catch (error) {
    if (error instanceof GoogleAuthError) throw error;
    throw mapError(error);
  }
}

export async function signOutFirebase(): Promise<void> {
  await Promise.allSettled([firebaseSignOut(getAuth()), GoogleSignin.signOut()]);
}

export function hasFirebaseSession(): boolean {
  return Boolean(getAuth().currentUser);
}
