import "../global.css";
import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Slot } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { BrandMark } from "../components/ui/AppHeader";
import { AppText } from "../components/ui/AppText";
import { colors, spacing } from "../constants/theme";
import { useForegroundSync } from "../hooks/use-app-state";
import { useAppStore } from "../stores/app-store";
import { useAuthStore } from "../stores/auth-store";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const hydrateApp = useAppStore((s) => s.hydrate);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      await Promise.all([hydrateApp(), bootstrap()]);
      if (!active) return;
      setReady(true);
      await SplashScreen.hideAsync().catch(() => undefined);
    })();
    return () => { active = false; };
  }, [hydrateApp, bootstrap]);

  useForegroundSync();

  if (!ready) {
    return (
      <View style={styles.splash}>
        <BrandMark />
        <AppText variant="display" tone="burgundy">DockKey</AppText>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <Slot />
    </>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg
  }
});
