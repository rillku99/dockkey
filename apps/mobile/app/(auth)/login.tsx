import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "../../components/ui/Screen";
import { AppText } from "../../components/ui/AppText";
import { Card } from "../../components/ui/Card";
import { PrimaryButton } from "../../components/ui/PrimaryButton";
import { StateView } from "../../components/ui/StateView";
import { BrandMark } from "../../components/ui/AppHeader";
import { colors, spacing } from "../../constants/theme";
import { useAuthStore } from "../../stores/auth-store";

export default function LoginScreen() {
  const router = useRouter();
  const signInGoogle = useAuthStore((s) => s.signInGoogle);
  const loading = useAuthStore((s) => s.loading);
  const storeError = useAuthStore((s) => s.error);
  const [offline, setOffline] = useState(false);

  async function handleSignIn() {
    setOffline(false);
    try {
      await signInGoogle();
      router.replace("/home");
    } catch (error) {
      if (error instanceof Error && /terhubung|network/i.test(error.message)) setOffline(true);
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <BrandMark />
        <AppText variant="display" tone="burgundy" style={styles.title}>DockKey</AppText>
        <AppText variant="body" tone="muted" style={styles.subtitle}>
          Lima alat dalam satu aplikasi. Masuk dengan akun Google untuk memakai kuota harian Anda.
        </AppText>
      </View>

      <Card style={styles.card}>
        <AppText variant="heading" tone="burgundy">Masuk wajib dengan Google</AppText>
        <AppText variant="body" tone="muted" style={styles.copy}>
          Firebase Authentication membuat sesi Anda. Server memverifikasi token sebelum membuka alat atau kuota.
        </AppText>
        {storeError ? (
          <StateView kind="error" title="Masuk gagal" message={storeError} />
        ) : null}
        {offline ? (
          <StateView kind="offline" title="Sedang offline" message="Periksa koneksi internet lalu coba lagi." />
        ) : null}
        <PrimaryButton
          label="Masuk dengan Google"
          variant="secondary"
          loading={loading}
          onPress={handleSignIn}
          style={styles.button}
        />
      </Card>

      <AppText variant="caption" tone="muted" style={styles.footnote}>
        Dengan melanjutkan, Anda menyetujui Ketentuan Layanan dan Kebijakan Privasi DockKey.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", marginTop: spacing.xxxl, marginBottom: spacing.xxl, gap: spacing.md },
  title: { marginTop: spacing.sm },
  subtitle: { textAlign: "center", maxWidth: 320 },
  card: { gap: spacing.md, borderTopWidth: 3, borderTopColor: colors.coral },
  copy: { marginBottom: spacing.sm },
  button: { marginTop: spacing.sm },
  footnote: { textAlign: "center", marginTop: spacing.xl }
});
