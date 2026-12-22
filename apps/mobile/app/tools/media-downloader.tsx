import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { File } from "expo-file-system";
import { RequireAuth } from "../../components/RequireAuth";
import { AppHeader } from "../../components/ui/AppHeader";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { QuotaChip } from "../../components/ui/QuotaChip";
import { Screen } from "../../components/ui/Screen";
import { StateView } from "../../components/ui/StateView";
import { TextField } from "../../components/ui/TextField";
import { colors, spacing } from "../../constants/theme";
import { useQuota } from "../../hooks/use-quota";
import { saveToGallery } from "../../hooks/use-permissions";
import { ApiError, generateRequestId, resolveMedia } from "../../services/api";
import { cleanupFile, downloadMedia, formatBytes, formatDuration, shareFile } from "../../services/media";
import type { MediaFormat, MediaInfo } from "../../services/types";
import { useAuthStore } from "../../stores/auth-store";

function Content() {
  const { toolQuota } = useQuota("media_downloader");
  const [url, setUrl] = useState("");
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeFormat, setActiveFormat] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<{ file: File; mime: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  async function submit() {
    setError(null);
    setNotice(null);
    setInfo(null);
    setDownloaded(null);
    setOffline(false);
    if (url.trim().length < 8) {
      setError("Tempel tautan YouTube, TikTok, atau Instagram terlebih dahulu.");
      return;
    }
    setBusy(true);
    try {
      const response = await resolveMedia(url.trim(), generateRequestId());
      setInfo(response.data);
      await useAuthStore.getState().refreshQuota();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "NETWORK" || cause.code === "TIMEOUT")) setOffline(true);
      setError(cause instanceof Error ? cause.message : "Tautan gagal diproses.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFormat(format: MediaFormat) {
    if (!info) return;
    setActiveFormat(format.id);
    setNotice(null);
    setError(null);
    try {
      const file = await downloadMedia(format, info.title);
      setDownloaded({ file, mime: format.kind === "audio" ? "audio/mpeg" : "video/mp4" });
      setNotice("Berkas siap. Pilih Simpan ke galeri atau Bagikan.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal mengunduh berkas.");
    } finally {
      setActiveFormat(null);
    }
  }

  async function handleSave() {
    if (!downloaded) return;
    const result = await saveToGallery(downloaded.file);
    setNotice(result.message);
  }

  async function handleShare() {
    if (!downloaded) return;
    try {
      await shareFile(downloaded.file, downloaded.mime);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Gagal membagikan berkas.");
    }
  }

  return (
    <Screen>
      <AppHeader title="Media Downloader" showBack />
      {toolQuota ? <QuotaChip {...toolQuota} /> : null}

      <Card style={styles.card}>
        <TextField
          label="Tautan video"
          value={url}
          onChangeText={setUrl}
          placeholder="https://youtube.com/watch?v=..."
          keyboardType="url"
          hint="YouTube, TikTok, dan Instagram publik. Maksimal 1080p."
        />
        <PrimaryButton
          label="Ambil format unduhan"
          loading={busy}
          onPress={submit}
          disabled={toolQuota?.remaining === 0}
        />
      </Card>

      {offline ? <StateView kind="offline" title="Sedang offline" message={error ?? undefined} onRetry={submit} /> : null}
      {!offline && error ? <StateView kind="error" title="Tidak dapat memproses" message={error} onRetry={submit} /> : null}
      {notice ? <View style={styles.notice}><AppText variant="caption" tone="success">{notice}</AppText></View> : null}

      {info ? (
        <Card style={styles.result}>
          <AppText variant="heading" tone="burgundy">{info.title}</AppText>
          <AppText variant="caption" tone="muted">
            {info.author} · {info.platform.toUpperCase()}
            {info.durationSeconds ? ` · ${formatDuration(info.durationSeconds)}` : ""}
            {info.provider ? ` · via ${info.provider}` : ""}
          </AppText>
          <AppText variant="label" tone="ink">Format tersedia</AppText>
          {info.formats.map((format) => (
            <Pressable
              key={format.id}
              accessibilityRole="button"
              accessibilityLabel={`Unduh ${format.label} ${format.ext}`}
              disabled={activeFormat !== null}
              onPress={() => void handleFormat(format)}
              style={({ pressed }) => [styles.format, pressed && styles.pressed]}
            >
              <View>
                <AppText variant="body" tone="ink">{format.label} ({format.ext.toUpperCase()})</AppText>
                <AppText variant="caption" tone="muted">
                  {format.kind === "audio" ? "Audio" : "Video"}
                  {format.sizeBytes ? ` · ${formatBytes(format.sizeBytes)}` : ""}
                </AppText>
              </View>
              <AppText variant="caption" tone="coral">
                {activeFormat === format.id ? "Mengunduh..." : "Unduh"}
              </AppText>
            </Pressable>
          ))}
          {downloaded ? (
            <View style={styles.actions}>
              <PrimaryButton label="Simpan ke galeri" variant="secondary" onPress={handleSave} />
              <PrimaryButton label="Bagikan" variant="ghost" onPress={handleShare} />
              <PrimaryButton
                label="Bersihkan berkas sementara"
                variant="ghost"
                onPress={() => { cleanupFile(downloaded.file); setDownloaded(null); setNotice(null); }}
              />
            </View>
          ) : null}
        </Card>
      ) : !busy ? (
        <StateView kind="empty" title="Belum ada hasil" message="Tempel tautan lalu tekan Ambil format unduhan." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, marginBottom: spacing.lg },
  result: { gap: spacing.md },
  format: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    gap: spacing.md, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.line
  },
  pressed: { opacity: 0.7 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  notice: { padding: spacing.md, backgroundColor: colors.subtle, borderRadius: 10, marginBottom: spacing.lg }
});

export default function MediaDownloaderScreen() {
  return <RequireAuth><Content /></RequireAuth>;
}
