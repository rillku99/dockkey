import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { AppHeader } from "../../components/ui/AppHeader";
import { spacing } from "../../constants/theme";
import { useAppStore } from "../../stores/app-store";

const SECTIONS = [
  {
    title: "Ketentuan Layanan",
    body: "DockKey menyediakan lima kategori alat dengan kuota harian paket Free. Kuota dihitung dan ditegakkan di server berdasarkan tanggal Asia/Jakarta, bukan jam perangkat. Penyedia eksternal dapat menolak konten tertentu sesuai kebijakan masing-masing."
  },
  {
    title: "Akun dan Autentikasi",
    body: "Masuk wajib menggunakan Google melalui Firebase Authentication. DockKey hanya menerima Firebase ID Token yang diverifikasi di server. Kredensial layanan Firebase Admin tidak pernah disimpan di aplikasi."
  },
  {
    title: "Kebijakan Privasi",
    body: "DockKey menyimpan profil akun, preferensi, kuota, dan catatan pemakaian di Cloud Firestore. Token sesi disimpan di penyimpanan aman perangkat. Cache lokal hanya untuk tampilan dan tidak pernah menentukan izin atau kuota. Logout mencabut token sesi."
  }
];

export default function TermsScreen() {
  const router = useRouter();
  const acceptTerms = useAppStore((s) => s.acceptTerms);
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    try {
      await acceptTerms();
      router.replace("/login");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <AppHeader title="Ketentuan & Privasi" showBack />
      <AppText variant="title" tone="burgundy" style={styles.headline}>Sebelum mulai</AppText>
      <View style={styles.sections}>
        {SECTIONS.map((section) => (
          <Card key={section.title} style={styles.card}>
            <AppText variant="heading" tone="burgundy">{section.title}</AppText>
            <AppText variant="body" tone="muted" style={styles.body}>{section.body}</AppText>
          </Card>
        ))}
      </View>
      <PrimaryButton label="Setuju dan lanjut" loading={busy} onPress={accept} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headline: { marginBottom: spacing.lg },
  sections: { gap: spacing.md, marginBottom: spacing.xl },
  card: { gap: spacing.sm },
  body: { lineHeight: 22 }
});
