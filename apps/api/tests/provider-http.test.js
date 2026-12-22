import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config/env.js";
import { createAlightMotionProvider } from "../src/providers/alight-motion/index.js";
import { createMediaDownloaderProvider } from "../src/providers/media-downloader/index.js";
import { createAmTiktokPresetProvider } from "../src/providers/am-tiktok-preset/index.js";

function mockFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => handler(String(url), init);
  return () => { globalThis.fetch = original; };
}

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function configWith(providerEnv = {}) {
  return loadConfig({
    NODE_ENV: "test",
    AM_API_KEY: "test-am-key",
    APIPEDIA_API: "test-apipedia-key",
    FASTSAVER_API_KEY: "test-fastsaver-key",
    ...providerEnv
  });
}

test("Alight Motion mengirim x-api-key dan tidak meneruskan token sesi provider", async () => {
  let seen;
  const restore = mockFetch((url, init) => {
    seen = { url, init };
    return Promise.resolve(jsonResponse(200, {
      success: true,
      message: " magic link terkirim ",
      session_token: "SECRET_PROVIDER_TOKEN"
    }));
  });
  try {
    const run = createAlightMotionProvider(configWith());
    const result = await run({ action: "send", email: "user@example.com" });
    assert.equal(result.status, "accepted");
    assert.equal(result.message, "magic link terkirim");
    assert.equal(result.session_token, undefined);
    assert.equal(seen.url, "https://am-api-service.vercel.app/api/send-link");
    assert.equal(seen.init.headers["x-api-key"], "test-am-key");
  } finally {
    restore();
  }
});

test("Alight Motion gagal tertutup saat kredensial tidak ada", async () => {
  const run = createAlightMotionProvider(configWith({ AM_API_KEY: "" }));
  await assert.rejects(
    run({ action: "send", email: "user@example.com" }),
    (error) => error.status === 503 && error.code === "PROVIDER_NOT_CONFIGURED"
  );
});

test("Media Downloader melakukan failover APIPedia ke FastSaver", async () => {
  const restore = mockFetch((url) => {
    if (url.includes("apipedia.id")) return Promise.resolve(jsonResponse(429, { detail: "no credits" }));
    if (url.includes("fastsaver.io")) {
      return Promise.resolve(jsonResponse(200, {
        ok: true,
        video_id: "dQw4w9WgXcQ",
        filename: "Video (1080p).mp4",
        download_url: "https://cdn.example.com/video.mp4",
        duration: 30
      }));
    }
    return Promise.resolve(jsonResponse(404, {}));
  });
  try {
    const run = createMediaDownloaderProvider(configWith());
    const result = await run({ url: "https://youtu.be/dQw4w9WgXcQ" });
    assert.equal(result.provider, "fastsaver");
    assert.equal(result.platform, "youtube");
    assert.equal(result.formats[0].height, 1080);
    assert.equal(result.formats[0].url, "https://cdn.example.com/video.mp4");
  } finally {
    restore();
  }
});

test("Media Downloader mengembalikan error terkontrol saat semua penyedia gagal", async () => {
  const restore = mockFetch(() => Promise.resolve(jsonResponse(503, { detail: "down" })));
  try {
    const run = createMediaDownloaderProvider(configWith());
    await assert.rejects(
      run({ url: "https://www.tiktok.com/@user/video/7123456789012345678" }),
      (error) => error.status === 422 && error.code === "ALL_PROVIDERS_FAILED"
    );
  } finally {
    restore();
  }
});

test("AM TikTok Preset mengekstrak tautan dari caption", async () => {
  const restore = mockFetch(() => Promise.resolve(jsonResponse(404, {})));
  try {
    const cfg = configWith();
    const fakeResolveMedia = async () => ({
      platform: "tiktok",
      title: "Video preset",
      description: "Preset: https://alightcreative.com/am/share/xyz987",
      author: "creator",
      durationSeconds: 12,
      sourceId: "7123456789012345678",
      formats: [],
      provider: "apipedia"
    });
    const findPreset = createAmTiktokPresetProvider(cfg, fakeResolveMedia);
    const result = await findPreset({ url: "https://www.tiktok.com/@creator/video/7123456789012345678" });
    assert.equal(result.found, true);
    assert.equal(result.links.length, 1);
    assert.equal(result.links[0].source, "caption");
  } finally {
    restore();
  }
});
