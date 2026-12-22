import { AppError } from "../middleware/error-handler.js";
import { jakartaDateString, nextJakartaResetIso, quotaDocId } from "./jakarta-date.js";

export class QuotaExceededError extends AppError {
  constructor(toolId, view) {
    super(429, "QUOTA_EXCEEDED", "Kuota harian untuk alat ini sudah habis. Kembali besok pukul 00.00 WIB.", {
      toolId,
      ...view
    });
    this.name = "QuotaExceededError";
  }
}

function buildToolsMap(policies) {
  const tools = {};
  for (const [toolId, spec] of Object.entries(policies.tools)) {
    tools[toolId] = {
      limit: spec.limit,
      unit: spec.unit,
      label: spec.label,
      used: 0,
      remaining: spec.limit
    };
  }
  return tools;
}

function buildQuotaDoc(uid, date, plan, policies, FieldValue) {
  return {
    userId: uid,
    date,
    timezone: policies.timezone,
    plan,
    tools: buildToolsMap(policies),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
}

export function quotaView(doc, now = new Date()) {
  const tools = {};
  for (const [toolId, entry] of Object.entries(doc?.tools ?? {})) {
    tools[toolId] = {
      limit: entry.limit,
      used: entry.used,
      remaining: Math.max(0, entry.limit - entry.used),
      unit: entry.unit,
      label: entry.label
    };
  }
  return {
    date: doc?.date,
    timezone: doc?.timezone,
    plan: doc?.plan,
    tools,
    nextResetAt: nextJakartaResetIso(now)
  };
}

/**
 * Engine kuota harian berbasis transaksi Firestore.
 * Semua pengecekan, pemesanan (reserve),-idempotensi, komit, dan refund
 * dijalankan di server; klien tidak pernah dapat mengubah angka kuota.
 */
export function createQuotaEngine({ db, FieldValue, getPolicies }) {
  const quotaRef = (uid, date) => db.collection("daily_quotas").doc(quotaDocId(uid, date));
  const idemRef = (uid, requestId) => db.collection("idempotency_keys").doc(`${uid}_${requestId}`);
  const usageRef = () => db.collection("usage_logs").doc();

  async function getPoliciesSafe() {
    return getPolicies(db);
  }

  async function ensureDailyQuota(uid, plan, now = new Date()) {
    const date = jakartaDateString(now);
    const ref = quotaRef(uid, date);
    const policies = await getPoliciesSafe();
    const snap = await ref.get();
    if (snap.exists && snap.data().date === date && snap.data().plan === plan) {
      return snap.data();
    }

    return db.runTransaction(async (tx) => {
      const fresh = await tx.get(ref);
      if (fresh.exists && fresh.data().date === date && fresh.data().plan === plan) {
        return fresh.data();
      }
      const data = buildQuotaDoc(uid, date, plan, policies, FieldValue);
      tx.set(ref, data, { merge: true });
      return data;
    });
  }

  async function getSnapshot(uid, plan, now = new Date()) {
    const doc = await ensureDailyQuota(uid, plan, now);
    return quotaView(doc, now);
  }

  /**
   * Memesan 1 unit kuota SEBELUM penyedia tagihan dipanggil.
   * Transaksi yang sama menulis idempotency key sehingga permintaan ganda
   * (requestId sama, termasuk permintaan bersamaan) tidak pernah memotong kuota dua kali.
   */
  async function reserve({ uid, plan, toolId, requestId, now = new Date() }) {
    const date = jakartaDateString(now);
    const policies = await getPoliciesSafe();
    const qRef = quotaRef(uid, date);
    const iRef = idemRef(uid, requestId);
    const nextResetAt = nextJakartaResetIso(now);

    return db.runTransaction(async (tx) => {
      const [qSnap, iSnap] = await Promise.all([tx.get(qRef), tx.get(iRef)]);

      if (iSnap.exists) {
        const idem = iSnap.data();
        if (idem.toolId !== toolId || idem.userId !== uid) {
          throw new AppError(409, "IDEMPOTENCY_CONFLICT", "Request ID sudah dipakai untuk operasi lain.");
        }
        if (idem.status === "completed") {
          return { duplicate: true, result: idem.result ?? null, view: quotaView(qSnap.data(), now) };
        }
        throw new AppError(409, "REQUEST_IN_PROGRESS", "Permintaan ini masih diproses. Tunggu sebentar lalu coba lagi.");
      }

      const existing = qSnap.exists ? qSnap.data() : null;
      const needsInit = !existing || existing.date !== date || existing.plan !== plan;
      const tools = needsInit ? buildToolsMap(policies) : { ...(existing.tools ?? {}) };
      for (const [id, spec] of Object.entries(policies.tools)) {
        if (!tools[id]) tools[id] = { limit: spec.limit, unit: spec.unit, label: spec.label, used: 0, remaining: spec.limit };
      }

      const entry = tools[toolId];
      if (!entry) throw new AppError(400, "UNKNOWN_TOOL", "Alat tidak dikenali.");
      if (entry.used >= entry.limit) {
        throw new QuotaExceededError(toolId, {
          date,
          timezone: policies.timezone,
          plan,
          nextResetAt,
          tool: { limit: entry.limit, used: entry.used, remaining: 0, unit: entry.unit, label: entry.label }
        });
      }

      const used = entry.used + 1;
      const remaining = Math.max(0, entry.limit - used);
      tools[toolId] = { ...entry, used, remaining };

      const quotaData = {
        userId: uid,
        date,
        timezone: policies.timezone,
        plan,
        tools,
        ...(existing?.createdAt ? { createdAt: existing.createdAt } : { createdAt: FieldValue.serverTimestamp() }),
        updatedAt: FieldValue.serverTimestamp()
      };
      tx.set(qRef, quotaData, { merge: true });
      tx.set(iRef, {
        userId: uid,
        toolId,
        requestId,
        status: "pending",
        quotaDate: date,
        createdAt: FieldValue.serverTimestamp()
      });

      return {
        duplicate: false,
        view: quotaView(quotaData, now)
      };
    });
  }

  /** Menandai operasi berhasil dan menulis usage_logs dengan usageAmount = 1. */
  async function commit({ uid, toolId, requestId, result = null }) {
    return db.runTransaction(async (tx) => {
      const iRef = idemRef(uid, requestId);
      const iSnap = await tx.get(iRef);
      if (!iSnap.exists) {
        throw new AppError(409, "RESERVATION_MISSING", "Pemesanan kuota tidak ditemukan.");
      }
      const idem = iSnap.data();
      if (idem.status === "completed") return { duplicate: true, result: idem.result ?? null };
      if (idem.status !== "pending") {
        throw new AppError(409, "RESERVATION_INVALID", "Status pemesanan tidak valid.");
      }
      tx.update(iRef, {
        status: "completed",
        result,
        completedAt: FieldValue.serverTimestamp()
      });
      tx.set(usageRef(), {
        userId: uid,
        toolId,
        usageAmount: 1,
        status: "success",
        requestId,
        createdAt: FieldValue.serverTimestamp()
      });
      return { duplicate: false, result };
    });
  }

  /**
   * Mengembalikan kuota bila penyedia gagal, lalu menghapus idempotency key
   * agar requestId yang sama dapat dicoba ulang. Tidak ada usageAmount positif.
   */
  async function refund({ uid, toolId, requestId }) {
    return db.runTransaction(async (tx) => {
      const iRef = idemRef(uid, requestId);
      const iSnap = await tx.get(iRef);
      if (!iSnap.exists || iSnap.data().status !== "pending") return;

      const idem = iSnap.data();
      const qRef = quotaRef(uid, idem.quotaDate || jakartaDateString());
      const qSnap = await tx.get(qRef);
      if (qSnap.exists) {
        const tools = { ...(qSnap.data().tools ?? {}) };
        const entry = tools[toolId];
        if (entry) {
          const used = Math.max(0, entry.used - 1);
          tools[toolId] = { ...entry, used, remaining: Math.max(0, entry.limit - used) };
          tx.set(qRef, { tools, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        }
      }
      tx.delete(iRef);
      tx.set(usageRef(), {
        userId: uid,
        toolId,
        usageAmount: 0,
        status: "failed",
        requestId,
        createdAt: FieldValue.serverTimestamp()
      });
    });
  }

  async function getUsageLogs(uid, limit = 25) {
    const snap = await db
      .collection("usage_logs")
      .where("userId", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();
    return snap.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        toolId: data.toolId,
        usageAmount: data.usageAmount,
        status: data.status,
        requestId: data.requestId,
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? data.createdAt ?? null
      };
    });
  }

  return { ensureDailyQuota, getSnapshot, reserve, commit, refund, getUsageLogs };
}
