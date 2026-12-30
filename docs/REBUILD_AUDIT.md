# Audit Rekonstruksi DockKey (Fase 1)

Tanggal: 2026-12-22. Audit dilakukan sebelum perubahan file.
Pembaruan validasi produksi: 2026-12-30.

## Ringkasan status verifikasi

### FIXED
- Firebase ID token refresh lifecycle (`apps/mobile/services/api.ts`): aktif memanggil `getIdToken(false)` melalui Firebase currentUser sebelum request dan fallback ke token tersimpan.
- Validasi keamanan Media Downloader (`apps/mobile/services/media.ts`): hanya URL HTTPS dengan host allowlist, pengecekan keberadaan berkas, dan batas ukuran file.
- Sinkronisasi batas Remove Background (`apps/mobile/app/tools/remove-bg.tsx` + backend): validasi 3 MB dilakukan sebelum konversi base64 dan berada di bawah payung batas JSON 5 MB.
- LightningCSS ARM64 persistence: hook `postinstall` di `apps/mobile/scripts/patch-lightningcss.js` memastikan stub aman diterapkan setelah instalasi dependency bersih pada Linux ARM64.
- TypeScript CSS typing (`apps/mobile/nativewind-env.d.ts`) dan pemisahan konfigurasi Expo (`app.json` + `app.config.js`) menghilangkan error typecheck dan warning konfigurasi ganda.
- Rate limiter Firestore terpusat (`apps/api/src/middleware/rate-limit.js`): store `rate_limits` lintas instance untuk production, fallback memori saat store gagal, serta header `Retry-After`.
- Engine kuota (`apps/api/src/quota/engine.js`): pemulihan reservasi pending stale setelah TTL 10 menit beserta rollback kuota dan konflik kepemilikan `requestId`.
- Margin timeout (`apps/api/src/config/env.js`, `apps/mobile/services/api.ts`, `.env.example`): request API 240 detik dan timeout klien panjang 210 detik di atas batas alat maksimum 200 detik.

### VERIFIED (berdasarkan eksekusi nyata)
- `npm test`: 30/30 lulus.
- `npm run build:api`: 45 file JS lolos syntax check.
- `npm run typecheck`: lolos tanpa error.
- `npx expo export --platform android --no-bytecode`: berhasil, bundle 5,3 MB (4045 modul).

### PARTIALLY VERIFIED
- `npx expo-doctor`: 20/22 cek lulus; 2 peringatan tersisa adalah konfigurasi app.json statis (tidak memengaruhi build) dan regresi Hermes V1 yang memerlukan upgrade SDK 57/RN 0.86 di luar target Expo SDK 56/RN 0.85.
- Smoke test lokal API (health 200, auth 401, firebase missing 503) berjalan tanpa kredensial live.
- Store rate limit Firestore dan pemulihan reservasi stale terverifikasi lewat tes unit dengan Firestore palsu; verifikasi live Firestore belum dilakukan.

### BLOCKED
- Google Sign-In nyata dan session restore perangkat memerlukan `apps/mobile/google-services.json`, OAuth Android Client ID + SHA-1 rilis, dan `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
- Firebase Admin live memerlukan service account (`FIREBASE_SERVICE_ACCOUNT_JSON` / kredensial Vercel).
- EAS production build/APK dan uji perangkat fisik memerlukan autentikasi EAS (`EXPO_TOKEN` / `eas login`) dan `google-services.json`.
- Integrasi penyedia live memerlukan API key (`AM_API_KEY`, APIPedia, FastSaver, InterAPI, Cutout Labs, useknockout, iLoveAPI).
- Kebijakan TTL Firestore `rate_limits.expireAt` perlu diaktifkan pada proyek Firebase milik pemilik.

### NOT IMPLEMENTED / DI LUAR CAKUPAN
- Upgrade ke Expo SDK 57 / React Native 0.86 (target arsitektur tetap SDK 56 / RN 0.85).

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
2. OAuth client Android untuk `com.dockkey.app` + SHA-1 rilis belum terdaftar. Google Sign-In di perangkat akan gagal dengan code 10 `DEVELOPER_ERROR` sampai didaftarkan.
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

## Perubahan validasi produksi terbaru (2026-12-30)

- `apps/mobile/scripts/patch-lightningcss.js` ditambahkan dan dipanggil lewat `postinstall` di `apps/mobile/package.json`.
- `apps/mobile/package.json` menambahkan `expo-constants`, `expo-linking`, `react-native-reanimated`, `react-native-worklets` yang dibutuhkan Metro/Expo SDK 56.
- `package.json` root memiliki `@babel/core@7.29.21` sebagai devDependency untuk hoisting Babel yang konsisten dengan SDK 56.
- `apps/mobile/nativewind-env.d.ts` menambahkan deklarasi `*.css`.
- `apps/mobile/app.config.js` membaca `app.json` secara eksplisit dengan fallback `DOCKKEY_REQUIRE_FIREBASE=1`.
- `.env.example`, `README.md`, dan dokumen ini diselaraskan dengan perilaku aktual.
