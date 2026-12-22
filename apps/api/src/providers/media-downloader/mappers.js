import { AppError } from "../../middleware/error-handler.js";
import { record, str } from "../http-client.js";

const MAX_VIDEO_HEIGHT = 1080;

function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function https(value) {
  const v = str(value);
  return /^https:\/\//i.test(v) ? v : undefined;
}

function parseHeight(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return undefined;
  const match = /(?:^|\D)(\d{3,4})p(?:\D|$)/i.exec(value);
  return match ? Number(match[1]) : undefined;
}

function addFormat(list, format) {
  if (!format.url || !/^https:\/\//i.test(format.url)) return;
  if (list.some((f) => f.id === format.id || f.url === format.url)) return;
  list.push(format);
}

export function finalizeFormats(info) {
  const seen = new Set();
  const video = [];
  const audio = [];
  for (const format of info.formats) {
    if (format.kind === "video") {
      if (format.height && format.height > MAX_VIDEO_HEIGHT) continue;
      const key = format.height ? `v-${format.height}` : `v-${format.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      video.push({ ...format, label: format.height ? `${format.height}p` : format.label });
    } else {
      const key = `a-${format.ext}`;
      if (seen.has(key)) continue;
      seen.add(key);
      audio.push(format);
    }
  }
  video.sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
  return { ...info, formats: [...video, ...audio].slice(0, 12) };
}

export function sanitizeWorkerInfo(raw) {
  if (!raw || typeof raw !== "object") {
    throw new AppError(502, "BAD_PROVIDER_RESPONSE", "Respons layanan media tidak valid.");
  }
  const data = raw;
  const platform = data.platform;
  if (platform !== "youtube" && platform !== "tiktok" && platform !== "instagram") {
    throw new AppError(502, "BAD_PROVIDER_RESPONSE", "Platform media tidak dikenali.");
  }
  const formats = [];
  for (const item of Array.isArray(data.formats) ? data.formats : []) {
    if (!item || typeof item !== "object") continue;
    const f = record(item);
    const id = str(f.id);
    const url = str(f.url);
    const kind = f.kind === "audio" ? "audio" : f.kind === "video" ? "video" : null;
    const label = str(f.label);
    const ext = str(f.ext);
    if (!id || !url || !kind || !label || !ext || !/^https:\/\//i.test(url)) continue;
    formats.push({
      id: id.slice(0, 40),
      kind,
      label: label.slice(0, 40),
      ext: ext.slice(0, 8),
      height: num(f.height),
      sizeBytes: num(f.sizeBytes),
      url
    });
  }
  if (formats.length === 0) {
    throw new AppError(502, "BAD_PROVIDER_RESPONSE", "Tidak ada format unduhan yang tersedia.");
  }
  return finalizeFormats({
    platform,
    title: (str(data.title) || "Tanpa judul").slice(0, 200),
    author: (str(data.author) || "Tidak diketahui").slice(0, 120),
    durationSeconds: Math.max(0, Math.min(num(data.durationSeconds) ?? 0, 60 * 60 * 4)),
    sourceId: typeof data.sourceId === "string"
      ? data.sourceId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || undefined
      : undefined,
    description: typeof data.description === "string" ? data.description.slice(0, 2000) || undefined : undefined,
    thumbnail: https(data.thumbnail),
    formats: formats.slice(0, 12)
  });
}

export function mapFastSaverFetch(raw, platform) {
  const r = record(raw);
  if (r.ok === false) throw new Error(str(r.detail) || "Provider menolak tautan ini.");
  const url = https(r.download_url);
  if (!url) throw new Error("Provider tidak mengembalikan tautan unduhan.");
  if (r.type === "album") throw new Error("Album/photo post belum didukung. Gunakan satu video.");
  const formats = [];
  addFormat(formats, { id: "video-hd", kind: "video", label: "Video", ext: "mp4", url, height: num(r.height) });
  const audio = https(r.music_url);
  if (audio) addFormat(formats, { id: "audio-mp3", kind: "audio", label: "MP3", ext: "mp3", url: audio });
  return {
    platform,
    title: (str(r.caption) || str(r.id) || "Video").slice(0, 200),
    author: (str(r.author) || "Tidak diketahui").slice(0, 120),
    durationSeconds: num(r.duration) ?? 0,
    sourceId: str(r.id) || undefined,
    description: str(r.caption) || undefined,
    thumbnail: https(r.thumbnail_url),
    formats: formats.slice(0, 12)
  };
}

export function mapFastSaverYoutube(raw) {
  const r = record(raw);
  if (r.ok === false) throw new Error(str(r.detail) || "Provider menolak tautan YouTube ini.");
  const url = https(r.download_url);
  if (!url) throw new Error("Provider tidak mengembalikan tautan unduhan YouTube.");
  const thumbs = record(r.thumbnails);
  const height = parseHeight(str(r.filename)) ?? parseHeight(str(r.resolution)) ?? parseHeight(str(r.quality));
  const formats = [];
  addFormat(formats, {
    id: "video", kind: "video", label: height ? `${height}p` : str(r.filename) || "Video",
    ext: "mp4", url, height
  });
  const audio = https(r.audio_url) ?? https(r.mp3_url);
  if (audio) addFormat(formats, { id: "audio-mp3", kind: "audio", label: "MP3", ext: "mp3", url: audio });
  return {
    platform: "youtube",
    title: (str(r.filename) || str(r.video_id) || "Video YouTube")
      .replace(/\s*\([^)]*\)/g, "").replace(/\.(mp4|webm|m4a|mp3)$/i, "").trim().slice(0, 200),
    author: "Tidak diketahui",
    durationSeconds: num(r.duration) ?? 0,
    sourceId: str(r.video_id) || undefined,
    thumbnail: https(thumbs.max) ?? https(thumbs.low),
    formats
  };
}

export function mapInterAPI(raw, platform) {
  const r = record(raw);
  if (str(r.status).toLowerCase() !== "success") {
    throw new Error(str(r.detail) || str(r.message) || "Provider menolak tautan ini.");
  }
  const formats = [];
  for (const item of Array.isArray(r.media) ? r.media : []) {
    const m = record(item);
    const url = https(m.url) ?? https(m.download_url);
    if (!url) continue;
    const type = str(m.type);
    const isAudio = type === "audio" || /m4a|mp3|audio/i.test(str(m.format_id) + str(m.quality) + str(m.ext));
    addFormat(formats, {
      id: str(m.format_id) || `${isAudio ? "a" : "v"}-${formats.length + 1}`,
      kind: isAudio ? "audio" : "video",
      label: str(m.quality) || (isAudio ? "Audio" : "Video"),
      ext: str(m.ext) || (isAudio ? "m4a" : "mp4"),
      height: num(m.height),
      url
    });
  }
  for (const [key, id, label, kind, ext] of [
    ["video_hd_url", "video-hd", "HD", "video", "mp4"],
    ["video_url", "video", "Video", "video", "mp4"],
    ["music_url", "audio", "MP3", "audio", "mp3"]
  ]) {
    const url = https(r[key]);
    if (url) addFormat(formats, { id, kind, label, ext, url });
  }
  if (formats.length === 0) throw new Error("Provider tidak mengembalikan format yang bisa diunduh.");
  return {
    platform,
    title: (str(r.title) || "Video").slice(0, 200),
    author: (str(r.author) || "Tidak diketahui").slice(0, 120),
    durationSeconds: Math.round(num(r.duration_sec) ?? 0),
    sourceId: str(r.id) || str(r.video_id) || undefined,
    description: str(r.description) || str(r.caption) || undefined,
    thumbnail: https(r.thumbnail),
    formats: formats.slice(0, 12)
  };
}

export function mapAPIPedia(raw, fallbackPlatform) {
  const r = record(raw);
  if (r.is_success === false) throw new Error("Konten belum bisa diambil saat ini. Coba lagi nanti.");
  const data = record(r.data);
  const platformValue = str(data.platform);
  const platform = ["youtube", "tiktok", "instagram"].includes(platformValue) ? platformValue : fallbackPlatform;
  const formats = [];
  for (const item of Array.isArray(data.formats) ? data.formats : []) {
    const f = record(item);
    const url = https(f.url);
    if (!url) continue;
    const kind = f.has_video === true ? "video" : f.has_audio === true ? "audio" : null;
    if (!kind) continue;
    const height = num(f.height);
    addFormat(formats, {
      id: str(f.format_id) || `${kind}-${formats.length + 1}`,
      kind,
      label: str(f.quality_label) || (height ? `${height}p` : kind === "audio" ? "Audio" : "Video"),
      ext: str(f.ext) || (kind === "audio" ? "m4a" : "mp4"),
      height,
      sizeBytes: num(f.filesize_bytes),
      url
    });
  }
  if (formats.length === 0) throw new Error("Tidak ada format unduhan yang tersedia untuk konten ini.");
  return {
    platform,
    title: (str(data.title) || str(data.id) || "Video").slice(0, 200),
    description: str(data.description) || undefined,
    author: (str(data.uploader) || "Tidak diketahui").slice(0, 120),
    durationSeconds: num(data.duration_seconds) ?? 0,
    sourceId: str(data.id) || undefined,
    thumbnail: https(data.thumbnail),
    formats: formats.slice(0, 12)
  };
}

export function shouldFailover(status, detail = "") {
  if (status === 402 || status === 429) return true;
  return /insufficient credits|no credits|balance|limit|quota|rate.?limit|top.?up/i.test(detail);
}
