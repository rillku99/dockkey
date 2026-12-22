import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { AppHeader } from "../../components/ui/AppHeader";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { StaleNotice } from "../../components/StaleNotice";
import { ToolIcon } from "../../components/ui/ToolIcon";
import { colors, radius, spacing } from "../../constants/theme";
import { TOOLS } from "../../constants/tools";
import { useAuth } from "../../hooks/use-auth";
import { useQuota } from "../../hooks/use-quota";

export default function ToolsScreen() {
  const router = useRouter();
  const { staleCache } = useAuth();
  const { quota } = useQuota();

  return (
    <Screen>
      <AppHeader title="Daftar alat" />
      {staleCache ? <StaleNotice message="Kuota tampilan mungkin tertunda. Sinkronkan saat online." /> : null}
      <AppText variant="body" tone="muted" style={styles.intro}>
        Semua alat membutuhkan sesi Google yang aktif. Kuota dicek server sebelum menjalankan alat.
      </AppText>

      <View style={styles.list}>
        {TOOLS.map((tool) => {
          const entry = quota?.tools[tool.id];
          return (
            <Pressable
              key={tool.id}
              accessibilityRole="button"
              accessibilityLabel={`Buka ${tool.name}`}
              onPress={() => router.push(tool.route)}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <Card style={styles.card}>
                <View style={styles.row}>
                  <View style={styles.iconBox}><ToolIcon icon={tool.icon} /></View>
                  <View style={styles.text}>
                    <AppText variant="heading" tone="burgundy">{tool.name}</AppText>
                    <AppText variant="caption" tone="muted">{tool.description}</AppText>
                  </View>
                </View>
                {entry ? (
                  <View style={styles.quotaLine}>
                    <AppText variant="caption" tone={entry.remaining === 0 ? "danger" : "coral"}>
                      Sisa {entry.remaining} dari {entry.limit} {entry.unit}
                    </AppText>
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: spacing.lg },
  list: { gap: spacing.md },
  item: { borderRadius: radius.card },
  pressed: { opacity: 0.85 },
  card: { gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  iconBox: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center"
  },
  text: { flex: 1, gap: spacing.xs },
  quotaLine: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.sm }
});
