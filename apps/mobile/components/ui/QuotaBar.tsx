import React from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "../../constants/theme";
import { AppText } from "./AppText";

type Props = {
  label: string;
  used: number;
  limit: number;
  unit: string;
};

export function QuotaBar({ label, used, limit, unit }: Props) {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0;
  const remaining = Math.max(0, limit - used);
  return (
    <View style={styles.row}>
      <View style={styles.head}>
        <AppText variant="body" tone="ink">{label}</AppText>
        <AppText variant="caption" tone={remaining === 0 ? "danger" : "muted"}>
          {used}/{limit} {unit}
        </AppText>
      </View>
      <View style={styles.track} accessibilityLabel={`${label}: ${used} dari ${limit} ${unit} terpakai`}>
        <View style={[styles.fill, { width: `${ratio * 100}%` as `${number}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.subtle, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.coral }
});
