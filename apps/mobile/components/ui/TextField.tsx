import React from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { colors, radius, spacing, typography } from "../../constants/theme";
import { AppText } from "./AppText";

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: "default" | "email-address" | "url" | "numeric";
  autoCapitalize?: "none" | "sentences" | "words";
  editable?: boolean;
  hint?: string;
};

export function TextField({
  label, value, onChangeText, placeholder, multiline = false,
  secureTextEntry = false, keyboardType = "default",
  autoCapitalize = "none", editable = true, hint
}: Props) {
  return (
    <View style={styles.group}>
      <AppText variant="label" tone="burgundy" style={styles.label}>{label}</AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        editable={editable}
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
      />
      {hint ? <AppText variant="caption" tone="muted" style={styles.hint}>{hint}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  label: { textTransform: "uppercase" },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.field,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.ink,
    ...typography.body,
    minHeight: 48
  },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  hint: { marginTop: 2 }
});
