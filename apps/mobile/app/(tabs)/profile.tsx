import React, { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { AppHeader } from "../../components/ui/AppHeader";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { StaleNotice } from "../../components/StaleNotice";
import { QuotaBar } from "../../components/ui/QuotaBar";
import { colors, radius, spacing } from "../../constants/theme";
import { TOOLS } from "../../constants/tools";
import { useAuth } from "../../hooks/use-auth";
import { useQuota } from "../../hooks/use-quota";
import { useAuthStore } from "../../stores/auth-store";

function nextResetLabel(iso: string | undefined): string {
  if (!iso) return "00.00 WIB besok";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit"
  }).format(new Date(iso)) + " WIB";
}

export default function ProfileScreen() {
  const router = useRouter();
  const { user, staleCache } = useAuth();
  const { quota } = useQuota();
  const signOut = useAuthStore((s) => s.signOut);
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
      router.replace("/login");
    } finally {
      setBusy(false);
    }
  }

  const initial = (user?.displayName || user?.email || "D").charAt(0).toUpperCase();

  return (
    <Screen>
      <AppHeader title="Profil" />
      {staleCache ? <StaleNotice message="Profil dan kuota ditampilkan dari cache lokal." /> : null}

      <Card style={styles.identity}>
        <View style={styles.avatar}>
          {user?.photoURL ? (
            <Image source={{ uri: user.photoURL }} style={styles.avatarImage} accessibilityLabel="Foto profil" />
          ) : (
            <AppText variant="title" tone="cream">{initial}</AppText>
          )}
        </View>
        <View style={styles.identityText}>
          <AppText variant="title" tone="burgundy">{user?.displayName ?? "Pengguna DockKey"}</AppText>
          <AppText variant="caption" tone="muted">{user?.email ?? "-"}</AppText>
        </View>
        <View style={styles.planPill}>
          <AppText variant="label" tone="burgundy">{quota?.plan?.toUpperCase() ?? "FREE"}</AppText>
        </View>
      </Card>

      <Card style={styles.section}>
        <AppText variant="heading" tone="burgundy">Kuota harian per alat</AppText>
        <AppText variant="caption" tone="muted">
          Tanggal {quota?.date ?? "-"} (Asia/Jakarta) · Reset {nextResetLabel(quota?.nextResetAt)}
        </AppText>
        <View style={styles.bars}>
          {TOOLS.map((tool) => {
            const entry = quota?.tools[tool.id];
            if (!entry) return null;
            return <QuotaBar key={tool.id} label={tool.name} used={entry.used} limit={entry.limit} unit={entry.unit} />;
          })}
        </View>
      </Card>

      <View style={styles.actions}>
        <PrimaryButton
          label="Rincian kuota & pemakaian"
          variant="ghost"
          onPress={() => router.push("/quota")}
        />
        <View style={styles.actionRow}>
          <PrimaryButton label="Pengaturan" variant="ghost" onPress={() => router.push("/settings")} />
          <PrimaryButton label="Keluar akun" variant="danger" loading={busy} onPress={handleSignOut} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.md, flexWrap: "wrap", marginBottom: spacing.lg },
  avatar: {
    width: 52, height: 52, borderRadius: radius.field,
    backgroundColor: colors.burgundy, alignItems: "center", justifyContent: "center", overflow: "hidden"
  },
  avatarImage: { width: 52, height: 52 },
  identityText: { flex: 1, gap: spacing.xs },
  planPill: { backgroundColor: colors.coral, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 8 },
  section: { gap: spacing.md, marginBottom: spacing.lg },
  bars: { gap: spacing.lg, marginTop: spacing.sm },
  actions: { gap: spacing.md },
  actionRow: { flexDirection: "row", gap: spacing.md }
});
