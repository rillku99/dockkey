import React from "react";
import { StyleSheet, View, type ViewProps } from "react-native";
import { colors, elevation, radius, spacing } from "../../constants/theme";

export function Card({ children, style, ...rest }: ViewProps) {
  return <View {...rest} style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    ...elevation.card
  }
});
