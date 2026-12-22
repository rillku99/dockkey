import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { ApiError, generateRequestId, runAlightMotion } from "../../services/api";
import { useAuthStore } from "../../stores/auth-store";

type Action = "send" | "verify";

function Content() {
  const { toolQuota, error: quotaError } = useQuota("alight_motion");
  const [action, setAction] = useState<Action>("send");
  const [email, setEmail] = useState("");
  const [magicLink, setMagicLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  async function submit() {
    setError(null);
    setMessage(null);
    setOffline(false);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Masukkan alamat email yang valid.");
      return;
    }
    if (action === "verify" && !/^https:\/\//i.test(magicLink.trim())) {
      setError("Masukkan tautan magic link HTTPS yang valid.");
      return;
    }
    setBusy(true);
    try {
      const response = await runAlightMotion(
        {
          action,
          email: email.trim().toLowerCase(),
          ...(action === "verify" ? { magicLink: magicLink.trim() } : {})
        },
        generateRequestId()
      );
      setMessage(response.data.message);
      await useAuthStore.getState().refreshQuota();
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === "NETWORK" || cause.code === "TIMEOUT")) {
        setOffline(true);
      }
      setError(cause instanceof Error ? cause.message : "Permintaan gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="Alight Motion Premium" showBack />
      {toolQuota ? <QuotaChip {...toolQuota} /> : null}

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Pilih tahap aktivasi</AppText>
        <View style={styles.tabs}>
          <PrimaryButton
            label="Kirim magic link"
            variant={action === "send" ? "secondary" : "ghost"}
            onPress={() => { setAction("send"); setError(null); setMessage(null); }}
          />
          <PrimaryButton
            label="Verifikasi link"
            variant={action === "verify" ? "secondary" : "ghost"}
            onPress={() => { setAction("verify"); setError(null); setMessage(null); }}
          />
        </View>

        <TextField
          label="Alamat email"
          value={email}
          onChangeText={setEmail}
          placeholder="nama@email.com"
          keyboardType="email-address"
          hint="Gunakan email yang terhubung ke akun Alight Motion Anda."
        />
        {action === "verify" ? (
          <TextField
            label="Tautan magic link"
            value={magicLink}
            onChangeText={setMagicLink}
            placeholder="https://..."
            keyboardType="url"
          />
        ) : null}

        {offline ? <StateView kind="offline" title="Sedang offline" message={error ?? undefined} /> : null}
        {!offline && error ? <StateView kind="error" title="Permintaan gagal" message={error} /> : null}
        {message ? <View style={styles.success}><AppText variant="body" tone="success">{message}</AppText></View> : null}
        {quotaError ? <AppText variant="caption" tone="muted">{quotaError}</AppText> : null}

        <PrimaryButton
          label={action === "send" ? "Kirim permintaan" : "Verifikasi magic link"}
          loading={busy}
          onPress={submit}
          disabled={toolQuota?.remaining === 0}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg },
  tabs: { flexDirection: "row", gap: spacing.sm },
  success: { backgroundColor: colors.subtle, padding: spacing.md, borderRadius: 10 }
});

export default function AlightMotionScreen() {
  return <RequireAuth><Content /></RequireAuth>;
}
