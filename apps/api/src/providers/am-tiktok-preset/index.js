import { AppError } from "../../middleware/error-handler.js";
import { normalizeMediaUrl } from "../media-downloader/url-validator.js";
import { findAlightPresetLinks } from "./preset-core.js";
import { fetchTikTokComments } from "./tiktok-comments.js";

/**
 * Mencari tautan preset Alight Motion pada caption dan komentar publik TikTok.
 * Tidak mengambil atau membuka tautan preset atas nama pengguna.
 */
export function createAmTiktokPresetProvider(config, resolveMedia) {
  return async function findPreset({ url }) {
    const { platform, url: normalized } = normalizeMediaUrl(url);
    if (platform !== "tiktok") {
      throw new AppError(422, "UNSUPPORTED_PLATFORM", "Preset AM saat ini hanya untuk tautan TikTok.");
    }

    const resolved = await resolveMedia({ url: normalized });
    const scan = await fetchTikTokComments(
      normalized,
      resolved.sourceId,
      config.providers.presetCommentTimeoutMs
    ).catch(() => null);

    const collected = new Map();
    const addFrom = (text, source, author) => {
      if (!text) return;
      for (const link of findAlightPresetLinks(text)) {
        if (collected.has(link.url)) continue;
        collected.set(link.url, {
          ...link,
          source,
          sourceAuthor: author,
          sourceText: text.slice(0, 240)
        });
      }
    };

    const caption = resolved.description ?? resolved.title ?? null;
    addFrom(caption, "caption", resolved.author);

    const ordered = [...(scan?.comments ?? [])].sort((a, b) => Number(b.isAuthor) - Number(a.isAuthor));
    for (const comment of ordered) {
      addFrom(comment.text, comment.parentId ? "reply" : "comment", comment.author);
    }

    const links = [...collected.values()];
    return {
      videoUrl: normalized,
      caption,
      author: resolved.author,
      links,
      found: links.length > 0,
      scannedComments: scan?.scannedComments ?? 0,
      scannedReplies: scan?.scannedReplies ?? 0,
      provider: resolved.provider
    };
  };
}
