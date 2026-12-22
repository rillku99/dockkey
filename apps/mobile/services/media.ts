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

export async function downloadMedia(format: MediaFormat, title: string): Promise<File> {
  const extension = format.ext.replace(/[^a-z0-9]/gi, "").slice(0, 5) || (format.kind === "audio" ? "mp3" : "mp4");
  const destination = new File(downloadsDir(), `${safeName(title)}-${Date.now()}.${extension}`);
  const task = File.createDownloadTask(format.url, destination);
  const file = await task.downloadAsync();
  if (!file) throw new Error("Unduhan dibatalkan.");
  return file;
}

/** Izin galeri diminta hanya ketika pengguna menekan Simpan. */
export async function saveMediaToGallery(file: File): Promise<void> {
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) {
    throw new Error("Izin galeri ditolak. Aktifkan izin penyimpanan untuk DockKey di pengaturan Android.");
  }
  await MediaLibrary.Asset.create(file.uri);
}

export async function shareFile(file: File, mimeType: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Berbagi berkas tidak tersedia di perangkat ini.");
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: "Simpan atau bagikan hasil DockKey" });
}

export async function writeBase64File(base64: string, extension: string, title: string): Promise<File> {
  const ext = extension.replace(/[^a-z0-9]/gi, "").slice(0, 5) || "png";
  const file = new File(downloadsDir(), `${safeName(title, "dockkey")}-${Date.now()}.${ext}`);
  file.create({ overwrite: true, intermediates: true });
  file.write(base64, { encoding: "base64" });
  return file;
}

export async function readFileBase64(uri: string): Promise<string> {
  return new File(uri).base64();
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
