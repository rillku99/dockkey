import React from "react";
import { Redirect } from "expo-router";
import { useAppStore } from "../stores/app-store";
import { useAuth } from "../hooks/use-auth";
import { StateView } from "../components/ui/StateView";
import { Screen } from "../components/ui/Screen";

export default function EntryGate() {
  const permissionsExplained = useAppStore((s) => s.permissionsExplained);
  const termsAccepted = useAppStore((s) => s.termsAccepted);
  const { hydrated, isAuthenticated, error } = useAuth();

  if (!hydrated) return <Screen><StateView kind="loading" title="Memuat sesi" /></Screen>;
  if (!permissionsExplained) return <Redirect href="/permissions" />;
  if (!termsAccepted) return <Redirect href="/terms" />;
  if (!isAuthenticated) {
    if (error?.toLowerCase().includes("tidak dapat terhubung")) {
      return (
        <Screen>
          <StateView
            kind="offline"
            title="Tidak dapat terhubung"
            message="Sesi tersimpan tidak dapat diverifikasi saat ini. Periksa koneksi internet."
          />
        </Screen>
      );
    }
    return <Redirect href="/login" />;
  }
  return <Redirect href="/home" />;
}
