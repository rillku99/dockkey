import React, { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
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
import { ApiError, findPreset, generateRequestId } from "../../services/api";
import type { PresetResult } from "../../services/types";
import { useAuthStore } from "../../stores/auth-store";

function Content() {
  const { toolQuota } = useQuota("am_tiktok_preset");
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<PresetResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  async function submit() {
    setError(null);
    setResult(null);
    setOffline(false);
    if (!/^https?:\/\//i.test(url.trim()) || !url.includes("tiktok.com")) {
      setError("Tempel tautan video TikTok yang valid (https://...tiktok.com/...).");
      return;
    }
    setBusy(true);
    try {
      const response = await findPreset(url.trim(), generateRequestId());
      setResult(response.data);
      await useAuthStore.getState().refreshQuota();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "NETWORK" || cause.code === "TIMEOUT")) setOffline(true);
      setError(cause instanceof Error ? cause.message : "Pencarian gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="AM TikTok Preset" showBack />
      {toolQuota ? <QuotaChip {...toolQuota} /> : null}

      <Card style={styles.card}>
        <TextField
          label="Tautan TikTok"
          value={url}
          onChangeText={setUrl}
          placeholder="https://www.tiktok.com/@user/video/..."
          keyboardType="url"
          hint="Preset dicari pada caption dan komentar publik. Tautan Alight Motion dibuka di aplikasi Alight Motion."
        />
        <PrimaryButton
          label="Cari preset"
          loading={busy}
          onPress={submit}
          disabled={toolQuota?.remaining === 0}
        />
      </Card>

      {offline ? <StateView kind="offline" title="Sedang offline" message={error ?? undefined} onRetry={submit} /> : null}
      {!offline && error ? <StateView kind="error" title="Pencarian gagal" message={error} onRetry={submit} /> : null}

      {result ? (
        result.found ? (
          <Card style={styles.result}>
            <AppText variant="heading" tone="burgundy">Tautan preset ditemukan</AppText>
            <AppText variant="caption" tone="muted">
              {result.author} · caption & {result.scannedComments + result.scannedReplies} komentar dipindai
            </AppText>
            {result.links.map((link) => (
              <Pressable
                key={link.url}
                accessibilityRole="link"
                accessibilityLabel={`Buka tautan preset dari ${link.source}`}
                onPress={() => void Linking.openURL(link.url).catch(() => setError("Tidak dapat membuka tautan preset."))}
                style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              >
                <AppText variant="caption" tone="coral">{link.url}</AppText>
                <AppText variant="caption" tone="muted">Sumber: {link.source} {link.sourceAuthor ? `(${link.sourceAuthor})` : ""}</AppText>
              </Pressable>
            ))}
          </Card>
        ) : (
          <StateView
            kind="empty"
            title="Tidak ada tautan preset"
            message="Tidak ditemukan tautan Alight Motion pada caption atau komentar publik video ini."
          />
        )
      ) : !busy ? (
        <StateView kind="empty" title="Belum ada pencarian" message="Tempel tautan TikTok lalu tekan Cari preset." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, marginBottom: spacing.lg },
  result: { gap: spacing.md },
  link: {
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: spacing.xs
  },
  pressed: { opacity: 0.7 }
});

export default function AmTiktokPresetScreen() {
  return <RequireAuth><Content /></RequireAuth>;
}
