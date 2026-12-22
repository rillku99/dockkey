import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Image as ImageIcon, FolderDown } from "lucide-react-native";
import { Screen } from "../../components/ui/Screen";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { BrandMark } from "../../components/ui/AppHeader";
import { colors, spacing } from "../../constants/theme";
import { useAppStore } from "../../stores/app-store";

const ITEMS = [
  {
    icon: <ImageIcon size={20} color={colors.coralDeep} />,
    title: "Akses galeri untuk memilih gambar",
    body: "Izin diminta hanya saat Anda membuka Remove Background dan memilih gambar dari perangkat."
  },
  {
    icon: <FolderDown size={20} color={colors.coralDeep} />,
    title: "Akses galeri untuk menyimpan hasil",
    body: "Izin diminta hanya saat Anda menyimpan video, audio, atau gambar hasil ke perangkat."
  }
];

export default function PermissionsScreen() {
  const router = useRouter();
  const completePermissions = useAppStore((s) => s.completePermissions);
  const [busy, setBusy] = useState(false);

  async function next() {
    setBusy(true);
    try {
      await completePermissions();
      router.replace("/terms");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.top}>
        <BrandMark />
        <AppText variant="display" tone="burgundy" style={styles.headline}>Izin yang dibutuhkan</AppText>
        <AppText variant="body" tone="muted">
          DockKey meminta izin Android hanya saat fitur yang membutuhkannya dibuka. Tidak ada izin latar belakang atau akses kontak.
        </AppText>
      </View>

      <View style={styles.list}>
        {ITEMS.map((item) => (
          <Card key={item.title} style={styles.item}>
            <View style={styles.icon}>{item.icon}</View>
            <View style={styles.itemText}>
              <AppText variant="heading" tone="ink">{item.title}</AppText>
              <AppText variant="caption" tone="muted">{item.body}</AppText>
            </View>
          </Card>
        ))}
      </View>

      <PrimaryButton label="Lanjut" loading={busy} onPress={next} style={styles.button} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: spacing.md, marginTop: spacing.xxl, marginBottom: spacing.xl },
  headline: { marginTop: spacing.sm },
  list: { gap: spacing.md, marginBottom: spacing.xl },
  item: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  icon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.subtle, alignItems: "center", justifyContent: "center"
  },
  itemText: { flex: 1, gap: spacing.xs },
  button: { marginTop: spacing.lg }
});
