import test from "node:test";
import assert from "node:assert/strict";
import { normalizeMediaUrl } from "../src/providers/media-downloader/url-validator.js";
import { findAlightPresetLinks } from "../src/providers/am-tiktok-preset/preset-core.js";
import { mapAPIPedia, sanitizeWorkerInfo } from "../src/providers/media-downloader/mappers.js";
import { decodeImagePayload } from "../src/providers/remove-bg/index.js";

test("URL validator menerima tautan publik dan menolak yang lain", () => {
  assert.equal(normalizeMediaUrl("https://youtu.be/dQw4w9WgXcQ").platform, "youtube");
  assert.equal(normalizeMediaUrl("youtu.be/dQw4w9WgXcQ").platform, "youtube");
  assert.equal(normalizeMediaUrl("https://www.tiktok.com/@user/video/7123456789012345678").platform, "tiktok");
  assert.equal(normalizeMediaUrl("https://www.instagram.com/reel/ABC123XYZ/").platform, "instagram");
  assert.throws(() => normalizeMediaUrl("http://youtube.com/watch?v=dQw4w9WgXcQ"), /HTTPS/);
  assert.throws(() => normalizeMediaUrl("https://youtube.com/playlist?list=abc"), /tautan video/);
  assert.throws(() => normalizeMediaUrl("https://evil.example.com/video/123"), /Hanya tautan/);
  assert.throws(() => normalizeMediaUrl("https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ"), /kredensial/);
});

test("ekstraktor preset hanya mengembalikan host Alight Motion", () => {
  const caption = "Coba preset https://alightcreative.com/am/share/abc123?ref=1 dan https://evil.com/am/share/xyz";
  const links = findAlightPresetLinks(caption);
  assert.equal(links.length, 1);
  assert.equal(links[0].host, "alightcreative.com");
  assert.equal(links[0].kind, "share");
  assert.equal(findAlightPresetLinks("https://alightcreative.com/profile/user").length, 0);
});

test("mapper APIPedia menyaring URL dan membatasi resolusi 1080p", () => {
  const info = mapAPIPedia({
    is_success: true,
    data: {
      platform: "youtube",
      id: "abc",
      title: "Judul",
      uploader: "Author",
      duration_seconds: 42,
      formats: [
        { format_id: "f1", url: "https://cdn.example.com/1080.mp4", has_video: true, has_audio: false, height: 1080, quality_label: "1080p", ext: "mp4" },
        { format_id: "f2", url: "https://cdn.example.com/2160.mp4", has_video: true, has_audio: false, height: 2160, quality_label: "4K", ext: "mp4" },
        { format_id: "f3", url: "https://cdn.example.com/a.m4a", has_video: false, has_audio: true, ext: "m4a" }
      ]
    }
  }, "youtube");
  const clean = sanitizeWorkerInfo(info);
  assert.equal(clean.formats.length, 2);
  assert.equal(clean.formats[0].height, 1080);
  assert.equal(clean.formats[1].kind, "audio");
});

test("decodeImagePayload menolak format dan ukuran tidak valid", () => {
  const small = Buffer.from("1234").toString("base64");
  assert.equal(decodeImagePayload(small, "foto.png", 3000000).mime, "image/png");
  assert.throws(() => decodeImagePayload(`data:image/gif;base64,${small}`, "foto.gif", 3000000), /PNG, JPG, atau WebP/);
  assert.throws(() => decodeImagePayload(Buffer.alloc(100).toString("base64"), "foto.png", 10), /melebihi batas/);
});
