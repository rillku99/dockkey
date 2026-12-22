import React from "react";
import { StyleSheet, View } from "react-native";
import { useNavigation } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { colors, spacing } from "../../constants/theme";
import { AppText } from "./AppText";
import { IconButton } from "./IconButton";

type Props = {
  title?: string;
  showBack?: boolean;
  right?: React.ReactNode;
};

export function AppHeader({ title, showBack = false, right }: Props) {
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        {showBack ? (
          <IconButton
            label="Kembali"
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={20} color={colors.burgundy} />}
          />
        ) : null}
        {title ? <AppText variant="title" tone="burgundy" numberOfLines={1}>{title}</AppText> : null}
      </View>
      {right}
    </View>
  );
}

/** Penanda identitas DockKey: inisial D di atas burgundy dengan titik coral. */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={[styles.mark, compact && styles.markCompact]}>
      <AppText variant={compact ? "heading" : "title"} tone="cream">D</AppText>
      <View style={styles.dot} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
    gap: spacing.md
  },
  left: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 },
  mark: {
    backgroundColor: colors.burgundy,
    borderRadius: 14,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  markCompact: { width: 36, height: 36, borderRadius: 10 },
  dot: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.coral
  }
});
