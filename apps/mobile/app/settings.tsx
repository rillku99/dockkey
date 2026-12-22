import React, { useState } from "react";
import { Switch, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../components/ui/Screen";
import { AppHeader } from "../components/ui/AppHeader";
import { AppText } from "../components/ui/AppText";
import { Card } from "../components/ui/Card";
import { PrimaryButton } from "../components/ui/PrimaryButton";
import { StateView } from "../components/ui/StateView";
import { colors, spacing } from "../constants/theme";
import { useAuth } from "../hooks/use-auth";
import { updateSettings } from "../services/api";
import { useAuthStore } from "../stores/auth-store";

export default function SettingsScreen() {
  const router = useRouter();
  const { user, settings } = useAuth();
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const signOut = useAuthStore((s) => s.signOut);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function toggleNotifications(value: boolean) {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateSettings({ notificationPreferences: { enabled: value } });
      await refreshSession();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pengaturan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
      router.replace("/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="Pengaturan" showBack />

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Akun</AppText>
        <AppText variant="body" tone="ink">{user?.displayName ?? "-"}</AppText>
        <AppText variant="caption" tone="muted">{user?.email ?? "-"}</AppText>
        <AppText variant="caption" tone="muted">Metode masuk: Google (Firebase Authentication)</AppText>
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Preferensi</AppText>
        <View style={styles.row}>
          <View style={styles.rowText}>
            <AppText variant="body" tone="ink">Notifikasi aplikasi</AppText>
            <AppText variant="caption" tone="muted">Simpan preferensi notifikasi ke akun Anda.</AppText>
          </View>
          <Switch
            accessibilityLabel="Notifikasi aplikasi"
            value={settings?.notificationPreferences.enabled ?? true}
            disabled={saving}
            onValueChange={toggleNotifications}
            trackColor={{ false: colors.line, true: colors.coralDeep }}
            thumbColor={colors.surface}
          />
        </View>
        <AppText variant="caption" tone="muted">Bahasa antarmuka: Indonesia</AppText>
        {saved ? <AppText variant="caption" tone="success">Preferensi tersimpan.</AppText> : null}
        {error ? <StateView kind="error" title="Gagal menyimpan" message={error} /> : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Sesi & keamanan</AppText>
        <AppText variant="caption" tone="muted">
          Token sesi disimpan di penyimpanan aman perangkat. Keluar akan mencabut token di Firebase.
        </AppText>
        <PrimaryButton label="Keluar dari akun" variant="danger" loading={busy} onPress={handleSignOut} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginBottom: spacing.lg },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  rowText: { flex: 1, gap: spacing.xs }
});
