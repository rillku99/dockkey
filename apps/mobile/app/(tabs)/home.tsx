import React from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Settings } from "lucide-react-native";
import { Screen } from "../../components/ui/Screen";
import { AppHeader, BrandMark } from "../../components/ui/AppHeader";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { QuotaBar } from "../../components/ui/QuotaBar";
import { StateView } from "../../components/ui/StateView";
import { IconButton } from "../../components/ui/IconButton";
import { StaleNotice } from "../../components/StaleNotice";
import { ToolIcon } from "../../components/ui/ToolIcon";
import { colors, radius, spacing } from "../../constants/theme";
import { TOOLS } from "../../constants/tools";
import { useAuth } from "../../hooks/use-auth";
import { useQuota } from "../../hooks/use-quota";

function formatReset(iso: string | undefined): string {
  if (!iso) return "00.00 WIB besok";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "00.00 WIB besok";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"
  }).format(date) + " WIB";
}

export default function HomeScreen() {
  const router = useRouter();
  const { user, staleCache, error } = useAuth();
  const { quota, refreshQuota } = useQuota(undefined, true);

  return (
    <Screen>
      <AppHeader
        right={
          <IconButton
            label="Pengaturan"
            icon={<Settings size={20} color={colors.burgundy} />}
            onPress={() => router.push("/settings")}
          />
        }
      />

      {staleCache ? <StaleNotice message="Data tampilan berasal dari cache. Sambungkan internet untuk menyegarkan kuota." /> : null}

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <BrandMark compact />
          <View style={styles.planTag}>
            <AppText variant="label" tone="burgundy">{quota?.plan?.toUpperCase() ?? "FREE"} PLAN</AppText>
          </View>
        </View>
        <AppText variant="display" tone="cream" style={styles.greeting}>
          Halo, {user?.displayName?.split(" ")[0] ?? "pengguna"}
        </AppText>
        <AppText variant="body" tone="cream" style={styles.heroCopy}>
          Kuota dihitung ulang setiap pukul 00.00 WIB. Sisa kuota hari ini di bawah ini.
        </AppText>
        <AppText variant="caption" tone="cream" style={styles.reset}>
          Reset berikutnya: {formatReset(quota?.nextResetAt)}
        </AppText>
      </View>

      <View style={styles.section}>
        <AppText variant="title" tone="burgundy" style={styles.sectionTitle}>Kuota hari ini</AppText>
        {!quota ? (
          <StateView
            kind={error ? "error" : "loading"}
            title={error ? "Gagal memuat kuota" : "Memuat kuota"}
            message={error ?? undefined}
            onRetry={() => void refreshQuota()}
          />
        ) : (
          <Card style={styles.quotaCard}>
            {TOOLS.map((tool, index) => {
              const entry = quota.tools[tool.id];
              if (!entry) return null;
              return (
                <View key={tool.id} style={index > 0 ? styles.divider : undefined}>
                  <QuotaBar label={tool.shortName} used={entry.used} limit={entry.limit} unit={entry.unit} />
                </View>
              );
            })}
            <PrimaryButton
              label="Lihat rincian kuota"
              variant="ghost"
              onPress={() => router.push("/quota")}
              style={styles.secondaryAction}
            />
          </Card>
        )}
      </View>

      <View style={styles.section}>
        <AppText variant="title" tone="burgundy" style={styles.sectionTitle}>Mulai dari alat</AppText>
        <Card style={styles.shortcut}>
          <View style={styles.shortcutRow}>
            <ToolIcon icon="Download" size={24} />
            <View style={styles.shortcutText}>
              <AppText variant="heading" tone="ink">Semua alat DockKey</AppText>
              <AppText variant="caption" tone="muted">Pilih alat dan cek sisa kuota sebelum menjalankannya.</AppText>
            </View>
          </View>
          <PrimaryButton label="Buka daftar alat" onPress={() => router.push("/tools")} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.burgundy,
    borderRadius: radius.card,
    padding: spacing.xl,
    gap: spacing.md,
    marginBottom: spacing.xl
  },
  heroTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  planTag: { backgroundColor: colors.coral, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 8 },
  greeting: { marginTop: spacing.sm },
  heroCopy: { opacity: 0.9 },
  reset: { opacity: 0.8, marginTop: spacing.xs },
  section: { marginBottom: spacing.xl, gap: spacing.md },
  sectionTitle: { marginTop: spacing.xs },
  quotaCard: { gap: spacing.lg },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 2 },
  secondaryAction: { marginTop: spacing.sm },
  shortcut: { gap: spacing.lg },
  shortcutRow: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  shortcutText: { flex: 1, gap: spacing.xs }
});
