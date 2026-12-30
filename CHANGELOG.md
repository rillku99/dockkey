# Changelog DockKey 4.0.0

## 4.0.0 - 2026-12-30

### Fixed
- Firebase ID token refresh lifecycle: mobile API client sekarang memperbarui ID token via `currentUser.getIdToken(false)` dari Firebase Auth sebelum request, dengan fallback token tersimpan; token dibersihkan saat logout atau sesi kedaluwarsa.
- Media Downloader: validasi URL HTTPS + host allowlist di client, pengecekan keberadaan file, batas ukuran file 250 MB, dan pemeriksaan hasil unduhan sebelum disimpan/dibagikan.
- Remove Background: batas gambar 3 MB divalidasi sebelum konversi Base64 di mobile dan backend memakai batas body JSON 5 MB, mencegah payload melewati `API_MAX_BODY_BYTES`.
- LightningCSS Linux ARM64: patch `postinstall` (`apps/mobile/scripts/patch-lightningcss.js`) memastikan fallback aman untuk binary native yang tidak tersedia, persisten setelah clean install dan kompatibel dengan Expo SDK 56 / React Native 0.85.
- TypeScript CSS module typings (`*.css`) dan konfigurasi Expo statis/dinamis (`app.json` + `app.config.js`) diperbaiki.
- Dependensi Expo Router (`expo-constants`, `expo-linking`) dan toolchain Babel/Metro (`@babel/core`, `react-native-reanimated`, `react-native-worklets`) diselaraskan untuk SDK 56.
- Margin timeout: default request API 240 detik, `.env.example` diselaraskan, dan timeout klien panjang mobile 210 detik agar melewati batas alat maksimum 200 detik.

### Changed
- Rate limiter backend mendukung store Firestore terpusat (`rate_limits`) dengan fallback memori serta header `Retry-After`.
- Quota engine menambahkan TTL reservasi pending (10 menit), pemulihan reservasi stale beserta rollback kuota, dan validasi kepemilikan idempotency key.
- Firebase Admin fail-closed dengan error terstruktur `FIREBASE_NOT_CONFIGURED` (503).
- Tes backend ditambah untuk konflik `requestId`, pemulihan reservasi stale, store rate limit Firestore lintas instance, dan fallback memori.

### Verified
- `npm test`: 30/30 lulus.
- `npm run build:api`: 45 file JS valid.
- `npm run typecheck`: lolos tanpa error.
- `npx expo export --platform android --no-bytecode`: bundel Android 5,3 MB berhasil diekspor.

### Blocked
- Verifikasi Google Sign-In perangkat nyata, Firebase live, EAS production build/APK, dan provider live memerlukan `google-services.json`, OAuth Android SHA-1/SHA-256, service account Firebase Admin, dan API key provider yang belum tersedia.
