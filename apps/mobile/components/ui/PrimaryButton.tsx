import React from "react";
import {
  ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps, type StyleProp, type ViewStyle
} from "react-native";
import { colors, radius, spacing, typography } from "../../constants/theme";

type Props = Omit<PressableProps, "children" | "style"> & {
  style?: StyleProp<ViewStyle>;
  label: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
};

const VARIANTS = {
  primary: { bg: colors.coralDeep, fg: colors.cream, border: colors.coralDeep },
  secondary: { bg: colors.burgundy, fg: colors.cream, border: colors.burgundy },
  ghost: { bg: colors.surface, fg: colors.burgundy, border: colors.line },
  danger: { bg: colors.danger, fg: colors.cream, border: colors.danger }
};

export function PrimaryButton({
  label, variant = "primary", loading = false, disabled = false, style, ...rest
}: Props) {
  const palette = VARIANTS[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && !inactive && styles.pressed,
        inactive && styles.disabled,
        style
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.field,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  label: { ...typography.heading },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 }
});
