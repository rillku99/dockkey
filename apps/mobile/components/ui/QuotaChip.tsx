import React from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "../../constants/theme";
import { AppText } from "./AppText";

export function QuotaChip({ used, limit, unit }: { used: number; limit: number; unit: string }) {
  const remaining = Math.max(0, limit - used);
  return (
    <View style={[styles.chip, remaining === 0 && styles.empty]}>
      <AppText variant="caption" tone={remaining === 0 ? "danger" : "burgundy"}>
        Sisa {remaining} dari {limit} {unit} hari ini
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    backgroundColor: colors.subtle,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.lg
  },
  empty: { borderWidth: 1, borderColor: colors.danger }
});
