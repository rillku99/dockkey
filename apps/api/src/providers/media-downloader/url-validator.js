import { AppError } from "../../middleware/error-handler.js";

const YOUTUBE_HOSTS = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be", "www.youtu.be"
]);
const TIKTOK_HOSTS = new Set([
  "tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"
]);
const INSTAGRAM_HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/;

function parseUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new AppError(422, "INVALID_MEDIA_URL", "Tempel tautan terlebih dahulu.");
  }
  if (rawUrl.length > 2048) throw new AppError(422, "INVALID_MEDIA_URL", "Tautan terlalu panjang.");
  let candidate = rawUrl.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) candidate = `https://www.youtube.com/watch?v=${candidate}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `https://${candidate.replace(/^\/+/, "")}`;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new AppError(422, "INVALID_MEDIA_URL", "Format tautan tidak valid.");
  }
  if (parsed.protocol !== "https:") throw new AppError(422, "INVALID_MEDIA_URL", "Tautan harus menggunakan HTTPS.");
  if (parsed.username || parsed.password) throw new AppError(422, "INVALID_MEDIA_URL", "Tautan tidak boleh memuat kredensial.");
  if (parsed.port) throw new AppError(422, "INVALID_MEDIA_URL", "Tautan dengan port khusus tidak didukung.");
  if (!parsed.hostname.includes(".")) throw new AppError(422, "INVALID_MEDIA_URL", "Domain tautan tidak valid.");
  return parsed;
}

function normalizeYoutube(parsed) {
  const host = parsed.hostname.toLowerCase();
  if (host === "youtu.be" || host === "www.youtu.be") {
    const id = parsed.pathname.split("/").filter(Boolean)[0];
    return id && VIDEO_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  if (parsed.pathname === "/watch") {
    const id = parsed.searchParams.get("v");
    return id && VIDEO_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  const shorts = /^\/shorts\/([A-Za-z0-9_-]{6,20})\/?$/.exec(parsed.pathname);
  if (shorts) return `https://www.youtube.com/shorts/${shorts[1]}`;
  const embed = /^\/embed\/([A-Za-z0-9_-]{6,20})\/?$/.exec(parsed.pathname);
  if (embed) return `https://www.youtube.com/watch?v=${embed[1]}`;
  return null;
}

function normalizeTiktok(parsed) {
  const host = parsed.hostname.toLowerCase();
  if (host === "vm.tiktok.com" || host === "vt.tiktok.com") {
    return /^\/[A-Za-z0-9]+\/?$/.test(parsed.pathname) ? `https://${host}${parsed.pathname}` : null;
  }
  if (/^\/@[^/]+\/video\/\d+\/?$/.test(parsed.pathname)) return `https://www.tiktok.com${parsed.pathname}`;
  if (/^\/t\/[A-Za-z0-9]+\/?$/.test(parsed.pathname)) return `https://www.tiktok.com${parsed.pathname}`;
  return null;
}

function normalizeInstagram(parsed) {
  const match = /^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,30})\/?$/.exec(parsed.pathname);
  return match ? `https://www.instagram.com${parsed.pathname.replace(/\/+$/, "")}/` : null;
}

/** Hanya tautan publik satu konten yang diterima, bukan playlist/profil/LIVE. */
export function normalizeMediaUrl(rawUrl) {
  const parsed = parseUrl(rawUrl);
  const host = parsed.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.has(host)) {
    const url = normalizeYoutube(parsed);
    if (url) return { platform: "youtube", url };
    throw new AppError(422, "INVALID_MEDIA_URL", "Gunakan tautan video YouTube, Shorts, atau youtu.be.");
  }
  if (TIKTOK_HOSTS.has(host)) {
    const url = normalizeTiktok(parsed);
    if (url) return { platform: "tiktok", url };
    throw new AppError(422, "INVALID_MEDIA_URL", "Gunakan tautan video TikTok publik (bukan profil atau LIVE).");
  }
  if (INSTAGRAM_HOSTS.has(host)) {
    const url = normalizeInstagram(parsed);
    if (url) return { platform: "instagram", url };
    throw new AppError(422, "INVALID_MEDIA_URL", "Gunakan tautan Reels, video, atau post Instagram publik.");
  }
  throw new AppError(422, "INVALID_MEDIA_URL", "Hanya tautan YouTube, TikTok, dan Instagram yang didukung.");
}
