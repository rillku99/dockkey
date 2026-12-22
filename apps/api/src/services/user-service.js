import { AppError } from "../middleware/error-handler.js";

function toIso(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate().toISOString();
  if (typeof value === "string") return value;
  return null;
}

function profileView(data) {
  return {
    uid: data.uid,
    displayName: data.displayName ?? null,
    email: data.email ?? null,
    photoURL: data.photoURL ?? null,
    plan: data.plan,
    status: data.status,
    createdAt: toIso(data.createdAt),
    updatedAt: toIso(data.updatedAt),
    lastLoginAt: toIso(data.lastLoginAt)
  };
}

function settingsView(data) {
  return {
    theme: data.theme ?? "system",
    language: data.language ?? "id",
    notificationPreferences: data.notificationPreferences ?? { enabled: true },
    updatedAt: toIso(data.updatedAt)
  };
}

export function createUserService({ db, FieldValue, quotaEngine, defaultPlan = "free" }) {
  const userRef = (uid) => db.collection("users").doc(uid);
  const settingsRef = (uid) => db.collection("user_settings").doc(uid);

  async function getOrCreateProfile(uid, tokenClaims, now = new Date()) {
    const ref = userRef(uid);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const nowTs = FieldValue.serverTimestamp();
      if (!snap.exists) {
        tx.set(ref, {
          uid,
          displayName: tokenClaims.name || null,
          email: tokenClaims.email || null,
          photoURL: tokenClaims.picture || null,
          plan: defaultPlan,
          status: "active",
          createdAt: nowTs,
          updatedAt: nowTs,
          lastLoginAt: nowTs
        });
        return;
      }
      const existing = snap.data();
      tx.update(ref, {
        displayName: tokenClaims.name || existing.displayName || null,
        email: tokenClaims.email || existing.email || null,
        photoURL: tokenClaims.picture || existing.photoURL || null,
        updatedAt: nowTs,
        lastLoginAt: nowTs
      });
    });

    const saved = await ref.get();
    const data = saved.data();

    const sRef = settingsRef(uid);
    const sSnap = await sRef.get();
    if (!sSnap.exists) {
      await sRef.set({
        theme: "system",
        language: "id",
        notificationPreferences: { enabled: true },
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    await quotaEngine.ensureDailyQuota(uid, data.plan, now);
    return profileView(data);
  }

  async function getProfile(uid) {
    const snap = await userRef(uid).get();
    if (!snap.exists) throw new AppError(404, "USER_NOT_FOUND", "Profil pengguna tidak ditemukan.");
    return profileView(snap.data());
  }

  async function getSettings(uid) {
    const snap = await settingsRef(uid).get();
    if (!snap.exists) {
      return { theme: "system", language: "id", notificationPreferences: { enabled: true }, updatedAt: null };
    }
    return settingsView(snap.data());
  }

  async function updateSettings(uid, input) {
    const ref = settingsRef(uid);
    const patch = { updatedAt: FieldValue.serverTimestamp() };
    if (input.theme !== undefined) patch.theme = input.theme;
    if (input.language !== undefined) patch.language = input.language;
    if (input.notificationPreferences !== undefined) {
      patch.notificationPreferences = input.notificationPreferences;
    }
    await ref.set(patch, { merge: true });
    return getSettings(uid);
  }

  return { getOrCreateProfile, getProfile, getSettings, updateSettings };
}
