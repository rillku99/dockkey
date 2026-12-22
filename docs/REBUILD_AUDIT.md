# Audit Rekonstruksi DockKey (Fase 1)

Tanggal: 2026-12-22. Audit dilakukan sebelum perubahan file.

## Temuan integrasi yang terbukti ada dan dimigrasi

Integrasi berikut memiliki implementasi nyata di kode lama (`apps/api/api/_lib/*`). Kontraknya dipindah ke `apps/api/src/providers/*` tanpa mengarang status "aktif" yang belum terverifikasi dengan kredensial baru.

| Integrasi | Bukti lama | Migrasi baru | Catatan status |
|---|---|---|---|
| Alight Motion | `provider-core.ts`, `provider.ts`: `POST /api/send-link`, `/api/verify-link`, header `x-api-key` | `src/providers/alight-motion/index.js` | Implementasi penuh, tetapi `AM_API_KEY` tidak tersedia setelah proyek Vercel lama dihapus (lihat `docs/AI_PROJECT_CONTEXT.md`). Tanpa key, endpoint gagal tertutup 503. |
| Media Downloader | `media-core.ts`, `media-provider-core.ts`, `media-provider.ts`: rantai APIPedia -> FastSaver -> InterAPI | `src/providers/media-downloader/*` | Instagram hanya APIPedia. Batas 1080p dan sanitasi format dipertahankan. |
| Remove Background | `removebg-core.ts`, `removebg.ts`, `ilove.ts`: Cutout Labs -> useknockout -> iLoveAPI | `src/providers/remove-bg/*` | Decode base64/data URL, batas 3 MB, failover hanya pada kuota/gangguan/jaringan. |
| AM TikTok Preset | `preset-core.ts`, `tiktok-comments.ts`, `handlers/preset.ts` | `src/providers/am-tiktok-preset/*` | Host allow-list Alight Motion, caption + komentar publik TikTok. |
| Google Sign-In native | `features/account/google-signin.ts` | `services/firebase.ts` | Sekarang melalui Firebase Authentication (`@react-native-firebase/auth`), bukan verifikasi Google JWKS ganda. |

## Temuan yang menghalangi verifikasi perangkat (perlu tindakan pemilik)

1. `apps/mobile/google-services.json` tidak ada di workspace.
2. OAuth client Android untuk `com.dockkey.app` + SHA-1 rilis belum terdaftar (lihat `docs/ANDROID_TEST_REPORT.md`). Google Sign-In di perangkat akan gagal dengan code 10 `DEVELOPER_ERROR` sampai didaftarkan.
3. `AM_API_KEY` dan kredensial penyedia lain perlu diisi ulang di environment/Vercel Secrets.
4. `firebase-admin` memerlukan service account server; tidak boleh dimasukkan ke aplikasi mobile.

## Fitur dan modus lama yang dihapus dari cakupan

Kategori di luar lima fitur resmi: music/Audius, document converter, payments/DOKU/manual, billing/checkout/transactions, admin email OTP, releases/APK hosting, telemetry (Analytics/Crashlytics), OTA, website `web/`, `packages/contracts`, `packages/db` (Supabase/Drizzle), `scripts/db-*`, `scripts/release.mjs`, `scripts/deploy.mjs`, `scripts/seed-plans.mjs`, dan dokumentasi lama yang terkait.

## Backup dan penghapusan (selesai)

Sebelum penghapusan, seluruh artefak lama disalin ke `E:\RillKU\DOCKKEY-LEGACY-BACKUP-20261222` (di luar workspace). Yang dihapus dari workspace:

- `apps/mobile/src`, `apps/mobile/.env.example` lama
- `apps/api/api/_lib`, `v1`, `v2`, `auth`, `apps/api/tests/*.test.ts`, `apps/api/tsconfig.json`, `apps/api/.env.example`
- `web/`, `packages/`, `scripts/`, `.github/`, `.vercel/`, `docs/` lama, `CHANGELOG.md`, `DOCKKEY_3_AUDIT.md`
- `package-lock.json` lama (digenerasi ulang untuk workspaces baru)

Sisa entry: `apps/api/api/index.js` untuk Vercel dan `apps/mobile/app` untuk Expo Router. `.agents/`, `.opencode/`, `AGENTS.md`, `LICENSE`, dan `firestore.rules` / `firestore.indexes.json` tetap dipertahankan.

## Pemetaan arsitektur

| Sebelum | Sesudah |
|---|---|
| Vercel Functions TypeScript di `api/v1/*`, `api/v2/*`, `_lib/*` | Express JS ESM di `apps/api/src/*`, satu entry `apps/api/api/index.js` |
| Better Auth + Google JWKS + Postgres/Drizzle/Supabase | Firebase Authentication + Firebase Admin SDK + Cloud Firestore |
| Kuota per IP/entitlement Postgres | Transaksi Firestore per UID per tanggal WIB + idempotency key |
| `apps/mobile/src/app/*` | `apps/mobile/app/*` (Expo Router) |
| AsyncStorage + SecureStore account token | SecureStore Firebase ID token + AsyncStorage cache tampilan |
| Telemetry, OTA, payment, music, document, admin | Dihapus; hanya lima kategori resmi |
