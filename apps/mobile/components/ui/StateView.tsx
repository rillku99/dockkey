import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { colors, spacing } from "../../constants/theme";
import { AppText } from "./AppText";
import { PrimaryButton } from "./PrimaryButton";

type Props = {
  kind: "loading" | "empty" | "error" | "offline";
  title: string;
  message?: string;
  onRetry?: () => void;
};

export function StateView({ kind, title, message, onRetry }: Props) {
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      {kind === "loading" ? <ActivityIndicator color={colors.coralDeep} /> : null}
      <AppText variant="heading" tone="burgundy">{title}</AppText>
      {message ? <AppText variant="body" tone="muted" style={styles.message}>{message}</AppText> : null}
      {onRetry && kind !== "loading" ? (
        <View style={styles.action}>
          <PrimaryButton label="Coba lagi" variant="ghost" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.xxxl, gap: spacing.md },
  message: { textAlign: "center", maxWidth: 320 },
  action: { marginTop: spacing.sm, minWidth: 160 }
});
