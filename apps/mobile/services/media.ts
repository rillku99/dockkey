import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import type { MediaFormat } from "./types";

function downloadsDir(): Directory {
  const dir = new Directory(Paths.cache, "dockkey-downloads");
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function safeName(value: string, fallback = "dockkey"): string {
  const base = value
    .normalize("NFKD")
    .replace(/[^\w\s.-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 70);
  return base || fallback;
}

const ALLOWED_HOSTS = [
  "youtube.com", "youtu.be", "tiktok.com", "instagram.com", "cdn.instagram.com",
  "googlevideo.com", "fbcdn.net", "akamaized.net"
];

function validateDownloadUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Tautan unduhan tidak valid.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Unduhan hanya diizinkan melalui koneksi HTTPS yang aman.");
  }
  const hostname = parsed.hostname.toLowerCase();
  const matched = ALLOWED_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
  if (!matched) {
    throw new Error("Host unduhan tidak diizinkan.");
  }
  return parsed;
}

export async function downloadMedia(format: MediaFormat, title: string): Promise<File> {
  const validatedUrl = validateDownloadUrl(format.url);
  const extension = format.ext.replace(/[^a-z0-9]/gi, "").slice(0, 5) || (format.kind === "audio" ? "mp3" : "mp4");
  const destination = new File(downloadsDir(), `${safeName(title)}-${Date.now()}.${extension}`);
  const task = File.createDownloadTask(validatedUrl.toString(), destination);
  const file = await task.downloadAsync();
  if (!file || !file.exists) {
    throw new Error("Unduhan gagal atau dibatalkan.");
  }
  const size = file.size ?? 0;
  if (size <= 0 || size > 250 * 1024 * 1024) {
    try { file.delete(); } catch {}
    throw new Error("Ukuran berkas unduhan tidak valid atau terlalu besar.");
  }
  return file;
}

/** Izin galeri diminta hanya ketika pengguna menekan Simpan. */
export async function saveMediaToGallery(file: File): Promise<{ message: string; assetId?: string }> {
  if (!file || !file.exists) {
    throw new Error("Berkas media tidak ditemukan di perangkat.");
  }
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) {
    throw new Error("Izin galeri ditolak. Aktifkan izin penyimpanan untuk DockKey di pengaturan Android.");
  }
  const asset = await MediaLibrary.Asset.create(file.uri);
  return { message: "Media berhasil disimpan ke galeri perangkat.", assetId: asset.id };
}

export async function shareFile(file: File, mimeType: string): Promise<void> {
  if (!file || !file.exists) {
    throw new Error("Berkas tidak ditemukan untuk dibagikan.");
  }
  if (!(await Sharing.isAvailableAsync())) throw new Error("Berbagi berkas tidak tersedia di perangkat ini.");
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: "Simpan atau bagikan hasil DockKey" });
}

export async function writeBase64File(base64: string, extension: string, title: string): Promise<File> {
  const ext = extension.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "png";
  const file = new File(downloadsDir(), `${safeName(title, "dockkey")}-${Date.now()}.${ext}`);
  file.create({ overwrite: true, intermediates: true });
  file.write(base64, { encoding: "base64" });
  if (!file.exists || (file.size ?? 0) === 0) {
    throw new Error("Gagal menulis berkas hasil proses.");
  }
  return file;
}

export async function readFileBase64(uri: string): Promise<string> {
  const file = new File(uri);
  if (!file.exists) {
    throw new Error("Berkas gambar tidak ditemukan.");
  }
  const size = file.size ?? 0;
  if (size > 3_500_000) {
    throw new Error("Ukuran gambar melebihi batas 3 MB sebelum diproses.");
  }
  return file.base64();
}

export function cleanupFile(file: File | null | undefined): void {
  try {
    if (file?.exists) file.delete();
  } catch {
    // Cache cleanup bersifat best-effort.
  }
}

export function formatBytes(bytes?: number): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${hours}:${String(minutes % 60).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}
