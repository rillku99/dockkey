import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import type { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { RequireAuth } from "../../components/RequireAuth";
import { AppHeader } from "../../components/ui/AppHeader";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { QuotaChip } from "../../components/ui/QuotaChip";
import { Screen } from "../../components/ui/Screen";
import { StateView } from "../../components/ui/StateView";
import { spacing } from "../../constants/theme";
import { useQuota } from "../../hooks/use-quota";
import { saveToGallery } from "../../hooks/use-permissions";
import { ApiError, generateRequestId, removeBackground } from "../../services/api";
import { cleanupFile, formatBytes, readFileBase64, shareFile, writeBase64File } from "../../services/media";
import { useAuthStore } from "../../stores/auth-store";

const MAX_IMAGE_BYTES = 3_000_000;

function Content() {
  const { toolQuota } = useQuota("remove_bg");
  const [sourceUri, setSourceUri] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState("gambar.png");
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [bytes, setBytes] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  async function pickImage() {
    setError(null);
    setNotice(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Izin galeri ditolak. Aktifkan izin foto untuk DockKey di pengaturan Android.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.9,
        exif: false
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
        setError("Gambar melebihi batas 3 MB. Pilih gambar yang lebih kecil.");
        return;
      }
      cleanupFile(resultFile);
      setResultFile(null);
      setProvider(null);
      setBytes(null);
      setSourceUri(asset.uri);
      setSourceName(asset.fileName || "gambar.png");
    } catch {
      setError("Galeri tidak dapat dibuka. Coba lagi.");
    }
  }

  async function run() {
    if (!sourceUri) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setOffline(false);
    try {
      const base64 = await readFileBase64(sourceUri);
      const response = await removeBackground({ image: base64, filename: sourceName }, generateRequestId());
      const file = await writeBase64File(response.data.image, "png", sourceName.replace(/\.[^.]+$/, "") || "tanpa-latar");
      setResultFile(file);
      setProvider(response.data.provider);
      setBytes(response.data.bytes);
      setNotice("Latar berhasil dihapus. Simpan PNG atau bagikan hasilnya.");
      await useAuthStore.getState().refreshQuota();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "NETWORK" || cause.code === "TIMEOUT")) setOffline(true);
      setError(cause instanceof Error ? cause.message : "Gambar gagal diproses.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="Remove Background" showBack />
      {toolQuota ? <QuotaChip {...toolQuota} /> : null}

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Pilih gambar</AppText>
        <AppText variant="caption" tone="muted">
          Format PNG, JPG, atau WebP, maksimal 3 MB. Izin galeri diminta hanya saat memilih gambar.
        </AppText>
        <PrimaryButton label="Pilih dari galeri" variant="ghost" onPress={pickImage} />
        {sourceUri ? (
          <View style={styles.preview}>
            <Image source={{ uri: sourceUri }} style={styles.image} accessibilityLabel="Pratinjau gambar asli" />
            <AppText variant="caption" tone="muted">{sourceName}</AppText>
          </View>
        ) : null}
        <PrimaryButton
          label="Hapus latar"
          loading={busy}
          onPress={run}
          disabled={!sourceUri || toolQuota?.remaining === 0}
        />
      </Card>

      {offline ? <StateView kind="offline" title="Sedang offline" message={error ?? undefined} onRetry={run} /> : null}
      {!offline && error ? <StateView kind="error" title="Gagal memproses" message={error} onRetry={sourceUri ? run : pickImage} /> : null}
      {notice ? <View style={styles.notice}><AppText variant="caption" tone="success">{notice}</AppText></View> : null}

      {resultFile ? (
        <Card style={styles.card}>
          <AppText variant="heading" tone="burgundy">Hasil PNG transparan</AppText>
          <AppText variant="caption" tone="muted">
            {formatBytes(bytes ?? undefined) ?? "PNG"}
            {provider ? ` · penyedia ${provider}` : ""}
          </AppText>
          <Image source={{ uri: resultFile.uri }} style={styles.image} accessibilityLabel="Hasil penghapusan latar" />
          <PrimaryButton
            label="Simpan ke galeri"
            variant="secondary"
            onPress={async () => setNotice((await saveToGallery(resultFile)).message)}
          />
          <PrimaryButton label="Bagikan" variant="ghost" onPress={() => void shareFile(resultFile, "image/png")} />
        </Card>
      ) : !busy && !sourceUri ? (
        <StateView kind="empty" title="Belum ada gambar" message="Pilih gambar dari galeri lalu tekan Hapus latar." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginBottom: spacing.lg },
  preview: { gap: spacing.sm },
  image: { width: "100%", height: 220, borderRadius: 12, backgroundColor: "#F1E6DA" },
  notice: { padding: spacing.md, backgroundColor: "#EAF3ED", borderRadius: 10, marginBottom: spacing.lg }
});

export default function RemoveBgScreen() {
  return <RequireAuth><Content /></RequireAuth>;
}
