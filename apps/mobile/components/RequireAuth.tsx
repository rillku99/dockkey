import React from "react";
import { Redirect } from "expo-router";
import { useAuth } from "../hooks/use-auth";
import { StateView } from "./ui/StateView";

/** Menjaga seluruh layar dan alat terlindungi sebelum Google Sign-In berhasil. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { hydrated, isAuthenticated, error } = useAuth();
  if (!hydrated) return <StateView kind="loading" title="Menyiapkan DockKey" />;
  if (!isAuthenticated) {
    if (error && error.toLowerCase().includes("tidak dapat terhubung")) {
      return <StateView kind="offline" title="Sedang offline" message={error} />;
    }
    return <Redirect href="/login" />;
  }
  return <>{children}</>;
}
