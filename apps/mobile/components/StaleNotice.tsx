import React from "react";
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "../constants/theme";
import { AppText } from "./ui/AppText";

/** Menandai data yang berasal dari cache saat perangkat offline atau gagal sinkron. */
export function StaleNotice({ message }: { message: string }) {
  return (
    <View style={styles.notice} accessibilityLiveRegion="polite">
      <AppText variant="caption" tone="burgundy">{message}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    backgroundColor: colors.subtle,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.coral,
    padding: spacing.md,
    marginBottom: spacing.lg
  }
});
