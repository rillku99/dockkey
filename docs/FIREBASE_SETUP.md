# Panduan Konfigurasi Firebase

## 1. Proyek Firebase

1. Buat atau buka proyek di Firebase Console.
2. Aktifkan **Build > Authentication > Sign-in method > Google**, pilih email dukungan proyek.
3. Aktifkan **Build > Firestore Database** (mode production).
4. Tambahkan aplikasi Android:
   - Package name: `com.dockkey.app`
   - App nickname: `DockKey`
   - Unduh `google-services.json` dan letakkan di `apps/mobile/google-services.json` (diabaikan git).
5. Tambahkan aplikasi Web untuk memperoleh konfigurasi publik (`EXPO_PUBLIC_FIREBASE_*`). Firebase Auth native memakai `google-services.json`, bukan web API key saat runtime Android, tetapi nilai publik ini tetap didokumentasikan di `.env.example`.

## 2. OAuth Google untuk Android

Google Sign-In native mencocokkan **package name + SHA-1** sertifikat penanda tangan APK.

1. Ambil SHA-1 dan SHA-256 sertifikat rilis:
   ```bash
   keytool -list -v -keystore path/to/release.keystore -alias <alias>
   ```
2. Di Google Cloud Console > **APIs & Services > Credentials**, buat OAuth Client ID tipe **Android**:
   - Package name: `com.dockkey.app`
   - SHA-1: nilai dari langkah 1.
   - SHA-256 juga dapat didaftarkan untuk verifikasi tambahan.
3. Buat OAuth Client ID tipe **Web application**. Salin **Client ID**-nya ke `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` di aplikasi mobile. Google Sign-In SDK memakai ID ini sebagai audience `idToken` yang ditukar ke Firebase Auth.
4. Pastikan OAuth consent screen sudah dikonfigurasi dan Google auth library aktif.

Tanpa langkah ini, tombol Google akan gagal dengan `DEVELOPER_ERROR` / code `10` pada perangkat.
Verifikasi runtime Google Sign-In pada perangkat fisik berstatus **BLOCKED** sampai `google-services.json` dan OAuth Android Client ID tersedia.

## 3. Firebase Admin SDK (server saja)

Buat service account di Firebase Console > **Project settings > Service accounts > Generate new private key**. Simpan file JSON di luar repository.

Pilih salah satu metode di environment backend / Vercel Secrets:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: seluruh isi JSON dalam satu baris; atau
- `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` (escape `\n` sebagai `\\n` bila melalui .env); atau
- `GOOGLE_APPLICATION_CREDENTIALS`: path absolut ke file JSON pada lingkungan self-host.

Jangan pernah memasukkan private key ke `EXPO_PUBLIC_*`, source code, atau APK.

## 4. Aturan dan indeks Firestore

```bash
firebase deploy --only firestore:rules --project <PROJECT_ID>
firebase deploy --only firestore:indexes --project <PROJECT_ID>
```

File: `firestore.rules` dan `firestore.indexes.json`.

Aturan menolak semua penulisan dari klien. Backend memakai Admin SDK yang melewati aturan, sehingga keamanan data bergantung pada verifikasi ID token di `src/middleware/auth.js` dan kerahasiaan kredensial server.

Aktifkan kebijakan TTL Firestore pada field `expireAt` untuk collection group `rate_limits` (Firebase Console > Firestore Database > TTL policies) agar dokumen rate limit kedaluwarsa otomatis. Tanpa TTL, pembatasan tetap berfungsi karena ID dokumen memuat `windowStart`, tetapi koleksi akan menumpuk.

## 5. Konfigurasi kuota terpusat (opsional)

Buat dokumen `system_config/tool_quotas` di Firestore:

```json
{
  "plan": "free",
  "timezone": "Asia/Jakarta",
  "tools": {
    "alight_motion": { "limit": 3, "unit": "operation", "label": "Alight Motion Premium" },
    "media_downloader": { "limit": 10, "unit": "job", "label": "Media Downloader" },
    "remove_bg": { "limit": 5, "unit": "image", "label": "Remove Background" },
    "am_tiktok_preset": { "limit": 5, "unit": "lookup", "label": "AM TikTok Preset" }
  }
}
```

Jika dokumen belum ada, backend memakai nilai default yang sama dari `src/quota/policies.js` (cache 60 detik). Klien tidak dapat mengubah dokumen ini.

## 6. Verifikasi

1. `npm test --workspace @dockkey/api` (lulus tanpa kredensial live).
2. Isi kredensial Admin di `.env`, jalankan `npm run dev:api`, lalu `GET /api/health`.
3. Jalankan aplikasi di Android, selesaikan onboarding, tekan **Masuk dengan Google**.
4. Periksa di Firestore: dokumen `users/{uid}`, `user_settings/{uid}`, dan `daily_quotas/{uid}_{YYYY-MM-DD}` terbentuk dengan UID dari Firebase.
5. Uji `POST /api/auth/me` dengan token tidak valid dan kedaluwarsa (harus 401).
6. Cabut sesi lewat **Keluar**, lalu coba pakai token lama (harus 401 `SESSION_EXPIRED`).

Status verifikasi:
- **VERIFIED**: `npm test`, `npm run typecheck`, `npm run build:api`, `npx expo export --platform android --no-bytecode`.
- **BLOCKED**: verifikasi Google Sign-In perangkat nyata, Firestore live, dan EAS production build sampai kredensial eksternal diisi pemilik.
