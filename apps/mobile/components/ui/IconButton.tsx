import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { colors } from "../../constants/theme";

type Props = {
  label: string;
  onPress: () => void;
  icon: React.ReactNode;
};

export function IconButton({ label, onPress, icon }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface
  },
  pressed: { opacity: 0.7 }
});
