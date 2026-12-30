# DockKey · Firebase Edition

Aplikasi Android multi-tools dengan lima kategori resmi, autentikasi Google melalui Firebase Authentication, dan kuota harian yang ditegakkan sepenuhnya di server berbasis Cloud Firestore.

## Fitur resmi

1. Alight Motion Premium
2. Google OAuth Authentication (Firebase Authentication + Google Sign-In)
3. Media Downloader (YouTube, TikTok, Instagram)
4. Remove Background
5. AM TikTok Preset

Fitur di luar daftar ini tidak lagi menjadi bagian dari aplikasi. Penyedia yang belum dikonfigurasi akan menolak permintaan dengan kode `PROVIDER_NOT_CONFIGURED` (503), bukan menampilkan tombol palsu.

## Arsitektur

```
DockKey/
├── apps/
│   ├── mobile/                 Expo + React Native + Expo Router + NativeWind
│   │   ├── app/                (auth), (tabs), tools, quota, settings
│   │   ├── components/         komponen UI terpusat
│   │   ├── hooks/              auth, quota, foreground sync, permissions
│   │   ├── services/           REST API, Firebase Auth, cache, media
│   │   ├── stores/             Zustand (auth & onboarding)
│   │   ├── constants/          design tokens & katalog alat
│   │   └── assets/
│   └── api/                    Express.js + Vercel Functions (JS ESM)
│       ├── api/index.js        entry Vercel
│       └── src/
│           ├── app.js, server.js
│           ├── config/         environment terpusat
│           ├── firebase/       Firebase Admin SDK
│           ├── middleware/     auth, validasi, CORS, rate limit, timeout, error
│           ├── quota/          tanggal WIB, policy, transaksi kuota + idempotensi
│           ├── services/       profil pengguna & orkestrasi alat
│           ├── providers/      alight-motion, media-downloader, remove-bg, am-tiktok-preset
│           ├── validators/     skema Zod
│           ├── routes/, controllers/
├── docs/
├── firestore.rules
├── package.json                npm workspaces, Node.js 26 LTS
└── .env.example
```

Business logic berada di `services/`, `quota/`, dan `providers/`. Route handler hanya menghubungkan validasi, autentikasi, dan controller.

## Alur autentikasi

1. Pengguna memilih Google Sign-In di aplikasi.
2. `@react-native-google-signin/google-signin` menghasilkan Google ID token.
3. `@react-native-firebase/auth` menukarnya menjadi sesi Firebase Authentication.
4. Mobile memperoleh Firebase ID Token (`user.getIdToken()`), menyimpannya di `expo-secure-store`, dan mengirimkannya sebagai `Authorization: Bearer <idToken>` ke `POST /api/auth/google`.
5. Backend memverifikasi token dengan `admin.auth().verifyIdToken(idToken, true)` (termasuk pengecekan pencabutan).
6. Backend membaca atau membuat `users/{uid}` dengan UID kanonik dari token, menyiapkan `user_settings/{uid}` dan kuota hari ini.
7. `POST /api/auth/logout` mencabut refresh token melalui `revokeRefreshTokens(uid)` dan mobile menghapus token lokal.

Tidak ada sistem verifikasi Google kedua di backend, tidak ada UID/email yang dipercaya dari body klien, dan tidak ada kredensial Admin di mobile.

## Kuota harian

- Tanggal dan reset resmi: `Asia/Jakarta`, pukul 00.00 WIB. Dihitung di server.
- Dokumen harian: `daily_quotas/{uid}_{YYYY-MM-DD}`.
- Batas default Free dibaca dari `system_config/tool_quotas` dengan fallback konfigurasi pusat (`src/quota/policies.js`), bukan dikodekan di route.
- Unit per alat berbeda: operasi, job unduhan, gambar, dan pencarian preset.
- Sebelum penyedia tagihan dipanggil, backend memesan 1 unit dalam transaksi Firestore bersama `idempotency_keys/{uid}_{requestId}`.
- Permintaan duplikat dengan `requestId` sama tidak memotong kuota dua kali.
- Jika penyedia gagal, kuota dikembalikan dalam transaksi dan dicatat di `usage_logs` dengan `usageAmount: 0`, `status: "failed"`.
- Respons setiap operasi alat mengembalikan sisa kuota terbaru pada `meta.quota`.

Aturan keamanan Firestore ada di [docs/FIRESTORE_RULES.md](docs/FIRESTORE_RULES.md) dan file `firestore.rules`.

## REST API

Semua respons memakai `{ "data": {}, "meta": {} }` atau `{ "error": { "code": "...", "message": "..." } }`.

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| GET | `/api/health` | tidak | Status layanan |
| POST | `/api/auth/google` | idToken di body | Verifikasi token Firebase, profil & kuota |
| POST | `/api/auth/logout` | Bearer | Cabut sesi |
| GET | `/api/auth/me` | Bearer | Profil, settings, kuota |
| GET | `/api/user/profile` | Bearer | Profil |
| PATCH | `/api/user/settings` | Bearer | theme, language, notificationPreferences |
| GET | `/api/user/quota` | Bearer | Kuota harian & waktu reset |
| GET | `/api/user/usage` | Bearer | Catatan pemakaian |
| POST | `/api/tools/alight-motion` | Bearer | `action: send\|verify`, `email`, `magicLink?` |
| POST | `/api/tools/media-downloader` | Bearer | `url`, `quality?` |
| POST | `/api/tools/remove-bg` | Bearer | `image` (base64/data URL), `filename?` |
| POST | `/api/tools/am-tiktok-preset` | Bearer | `url` (TikTok) |

Setiap tool menerima `requestId` di body atau header `Idempotency-Key` (minimal 8 karakter `[A-Za-z0-9_-]`). Jika tidak dikirim, server membuatnya.

## Persiapan Firebase

1. Buat proyek Firebase, aktifkan **Authentication > Sign-in method > Google** dan **Cloud Firestore**.
2. Tambahkan aplikasi Android dengan paket `com.dockkey.app`. Unduh `google-services.json` ke `apps/mobile/google-services.json` (di-gitignore).
3. Daftarkan SHA-1 sertifikat rilis Android di Firebase Console > Project settings dan di Google Cloud Console > Credentials > OAuth Client ID (Android).
4. Buat Web OAuth client ID (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) untuk Google Sign-In native.
5. Buat service account di Firebase Console > Project settings > Service accounts, unduh JSON-nya. Simpan isinya hanya di environment server / Vercel Secrets.
6. Terapkan aturan dan indeks: `firebase deploy --only firestore:rules,firestore:indexes --project <PROJECT_ID>`.
7. Isi `system_config/tool_quotas` di Firestore (opsional; jika kosong memakai default terpusat).

## Environment

Salin `.env.example` menjadi `.env` di root untuk backend (dimuat otomatis oleh `npm run dev:api` lewat `--env-file-if-exists`), dan atur `EXPO_PUBLIC_*` untuk mobile. Daftar lengkap lihat `.env.example` dan [docs/FIREBASE_SETUP.md](docs/FIREBASE_SETUP.md).

Wajib untuk backend: kredensial Firebase Admin (`FIREBASE_SERVICE_ACCOUNT_JSON` atau `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` + `FIREBASE_PROJECT_ID`, atau `GOOGLE_APPLICATION_CREDENTIALS`).
Wajib untuk mobile: `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `apps/mobile/google-services.json`.

Kredensial penyedia (`AM_API_KEY`, `APIPEDIA_API`, `FASTSAVER_API_KEY`, `INTERAPI_API_KEY`, `CUOUTLABS_API`, `USEKNOCKOUT_API`, `ILOVE_ID`, `ILOVE_TOKEN`) hanya di server.

## Menjalankan lokal

```bash
# Node.js 26 LTS
npm install
cp .env.example .env          # isi kredensial server
npm test                      # tes backend (tanpa kredensial live)
npm run dev:api               # http://localhost:3000
npm run dev:mobile            # Expo dev server
npm run android               # jalankan di perangkat/emulator
npm run typecheck             # TypeScript mobile
```

Emulator Android memakai `EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3000`. Perangkat fisik memakai IP LAN komputer yang menjalankan API.
Catatan: `apps/mobile/scripts/patch-lightningcss.js` berjalan otomatis lewat `postinstall` dan menjaga fallback LightningCSS pada Linux ARM64 setelah instalasi ulang dependency. Lihat `docs/REBUILD_AUDIT.md` dan `CHANGELOG.md` untuk status verifikasi lengkap.

## Build & deploy

```bash
npm run build:api
npm run build:apk:preview
npm run build:apk:production
```

Backend di Vercel: import repository, set root directory ke `apps/api`, isi Environment Variables (Firebase Admin + provider), lalu deploy. `apps/api/vercel.json` meneruskan `/api/(.*)` ke `api/index.js` dengan `maxDuration: 300`.

Android: `DOCKKEY_REQUIRE_FIREBASE=1` pada profil EAS memastikan build gagal bila `google-services.json` belum ada.

Jangan push ke GitHub, hapus konten remote, atau deploy produksi tanpa otorisasi eksplisit.

## Status implementasi & batasan

- Struktur monorepo, backend Express + Firebase Admin + engine kuota transaksi + 4 adapter penyedia + tes: **terimplementasi**.
- Aplikasi Expo Router + alur onboarding/login + 5 kategori alat + profil/kuota/settings + cache offline: **terimplementasi**.

## Hasil verifikasi sesi ini

- `npm run check`: `npm test` **30/30 lulus** (autentikasi, token kedaluwarsa, profil, settings, kuota WIB, transaksi bersamaan, idempotensi, pemulihan reservasi stale, refund kegagalan penyedia, rate limit memori & Firestore, fallback store, timeout, failover penyedia, error envelope) + `tsc --noEmit` mobile **lolos tanpa error**.
- `npm run build:api`: **45 file JS lolos `node --check`**.
- `npx expo export --platform android --no-bytecode`: **berhasil**, bundle Android 5,3 MB (`entry-890b21e4ee9d3e04d6eee79b51b9f06b.js`).
- Smoke test HTTP lokal: `/api/health` 200, endpoint terlindungi tanpa token 401, dengan token tanpa kredensial Firebase Admin 503 `FIREBASE_NOT_CONFIGURED`.
- Perbaikan permanen LightningCSS ARM64 diatur melalui `apps/mobile/scripts/patch-lightningcss.js` dengan hook `postinstall`.
- Sinkronisasi ukuran gambar Remove Background (maksimal 3 MB sebelum base64) dan keamanan URL Media Downloader (pemeriksaan HTTPS & host terverifikasi) telah diterapkan penuh.

## Batasan yang tersisa

- Verifikasi perangkat (Google Sign-In nyata, build APK Android, Firebase live) memerlukan `google-services.json`, OAuth Android terdaftar, dan kredensial Firebase Admin milik pemilik.
- Integrasi live penyedia bergantung pada kredensial yang harus diisi pemilik (`AM_API_KEY`, dll.).
- Rate limiter production memakai store Firestore `rate_limits` (fallback memori per instance bila Firestore gagal); verifikasi live dan kebijakan TTL `expireAt` memerlukan akses proyek Firestore milik pemilik.
- Backup kode lama tersimpan di `E:\RillKU\DOCKKEY-LEGACY-BACKUP-20261222` (lihat [docs/REBUILD_AUDIT.md](docs/REBUILD_AUDIT.md)).
