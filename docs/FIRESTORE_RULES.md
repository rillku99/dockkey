# Firestore Security Rules

File aturan: `firestore.rules` di root repository.

## Prinsip

1. **Default deny:** `match /{document=**} { allow read, write: if false; }`.
2. **Admin SDK melewati Rules:** semua penulisan kuota, usage, idempotensi, paket, dan profil dilakukan backend dengan `firebase-admin`. Aturan client tidak melindungi Admin SDK; perlindungan Admin SDK berasal dari verifikasi Firebase ID Token di middleware `src/middleware/auth.js` dan kredensial service account yang hanya ada di server.
3. **Klien tidak dapat mengubah kuota atau paket:** `daily_quotas`, `usage_logs`, `idempotency_keys`, dan `system_config` menolak seluruh akses klien.
4. **Profil dan pengaturan:** pengguna hanya dapat membaca `users/{uid}` dan `user_settings/{uid}` miliknya sendiri (`request.auth.uid == uid`). Semua penulisan ditolak dan harus melalui REST API.

## Koleksi

| Koleksi | Field utama | Akses klien |
|---|---|---|
| `users/{uid}` | uid, displayName, email, photoURL, plan, status, createdAt, updatedAt, lastLoginAt | read own, write deny |
| `user_settings/{uid}` | theme, language, notificationPreferences, updatedAt | read own, write deny |
| `daily_quotas/{uid_date}` | userId, date, timezone, plan, tools, createdAt, updatedAt | deny all |
| `usage_logs/{logId}` | userId, toolId, usageAmount, status, requestId, createdAt | deny all |
| `idempotency_keys/{uid_requestId}` | userId, toolId, requestId, status, quotaDate, result, createdAt | deny all |
| `system_config/tool_quotas` | plan, timezone, tools | deny all |
| `rate_limits/{windowStart_hash}` | count, windowStart, resetAtMs, expireAt | deny all (Admin SDK/rate limiter server) |

## Penerapan

```bash
firebase deploy --only firestore:rules --project <FIREBASE_PROJECT_ID>
```

Atau tempel isi `firestore.rules` ke Firebase Console > Firestore Database > Rules, lalu Publish.

## Catatan kuota

- Tanggal resmi dihitung backend memakai `Asia/Jakarta` (`src/quota/jakarta-date.js`), bukan jam perangkat.
- Satu dokumen per UID per tanggal kalender Jakarta (`daily_quotas/{uid}_{YYYY-MM-DD}`), sehingga tidak perlu reset massal setiap tengah malam.
- Perubahan kuota dilakukan dengan `db.runTransaction` pada `src/quota/engine.js`, dengan idempotency key untuk requestId yang sama.
- Kegagalan penyedia internal memicu `refund` dalam transaksi yang sama dengan penghapusan idempotency key, lalu mencatat `usage_logs` dengan `usageAmount: 0` dan `status: "failed"`.
- Rate limit production menggunakan store terpusat `rate_limits` melalui transaksi Firestore dengan fallback memori per instance bila store gagal.
- Reservasi kuota yang tertunda lebih dari 10 menit dipulihkan otomatis beserta pengembalian kuota oleh engine.
