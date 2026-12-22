import React from "react";
import { Text, type TextProps } from "react-native";
import { colors, typography } from "../../constants/theme";

type Variant = keyof typeof typography;

type Props = TextProps & {
  variant?: Variant;
  tone?: "ink" | "burgundy" | "muted" | "coral" | "danger" | "cream" | "success";
};

const TONES = {
  ink: colors.ink,
  burgundy: colors.burgundy,
  muted: colors.muted,
  coral: colors.coralDeep,
  danger: colors.danger,
  cream: colors.cream,
  success: colors.success
};

export function AppText({ variant = "body", tone = "ink", style, ...rest }: Props) {
  return <Text {...rest} style={[{ color: TONES[tone], ...typography[variant] }, style]} />;
}
