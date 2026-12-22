import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Screen } from "../components/ui/Screen";
import { AppHeader } from "../components/ui/AppHeader";
import { AppText } from "../components/ui/AppText";
import { Card } from "../components/ui/Card";
import { PrimaryButton } from "../components/ui/PrimaryButton";
import { QuotaBar } from "../components/ui/QuotaBar";
import { StateView } from "../components/ui/StateView";
import { StaleNotice } from "../components/StaleNotice";
import { colors, spacing } from "../constants/theme";
import { TOOLS } from "../constants/tools";
import { useAuth } from "../hooks/use-auth";
import { useQuota } from "../hooks/use-quota";
import { getUsage } from "../services/api";
import type { UsageLog } from "../services/types";

export default function QuotaScreen() {
  const { staleCache } = useAuth();
  const { quota, error, refreshQuota } = useQuota(undefined, true);
  const [logs, setLogs] = useState<UsageLog[] | null>(null);
  const [logsError, setLogsError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLogsError(null);
    try {
      const response = await getUsage();
      setLogs(response.data.items);
    } catch (err) {
      setLogsError(err instanceof Error ? err.message : "Gagal memuat riwayat pemakaian.");
    }
  }, []);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <Screen>
      <AppHeader title="Kuota harian" showBack />
      {staleCache ? <StaleNotice message="Data kuota berasal dari cache. Periksa koneksi untuk data terbaru." /> : null}

      {!quota ? (
        <StateView
          kind={error ? "error" : "loading"}
          title={error ? "Gagal memuat kuota" : "Memuat kuota"}
          message={error ?? undefined}
          onRetry={() => void refreshQuota()}
        />
      ) : (
        <Card style={styles.card}>
          <AppText variant="heading" tone="burgundy">Paket {quota.plan.toUpperCase()}</AppText>
          <AppText variant="caption" tone="muted">
            Tanggal resmi {quota.date} · {quota.timezone}
          </AppText>
          <AppText variant="body" tone="ink" style={styles.reset}>
            Reset berikutnya pukul 00.00 WIB. Server yang menentukan tanggal kuota, bukan jam perangkat.
          </AppText>
          <View style={styles.bars}>
            {TOOLS.map((tool) => {
              const entry = quota.tools[tool.id];
              if (!entry) return null;
              return (
                <QuotaBar
                  key={tool.id}
                  label={entry.label || tool.name}
                  used={entry.used}
                  limit={entry.limit}
                  unit={entry.unit}
                />
              );
            })}
          </View>
          <PrimaryButton label="Segarkan kuota" variant="ghost" onPress={() => void refreshQuota()} />
        </Card>
      )}

      <View style={styles.section}>
        <AppText variant="title" tone="burgundy">Catatan pemakaian</AppText>
        {logs === null ? (
          <StateView kind={logsError ? "error" : "loading"} title={logsError ? "Gagal memuat" : "Memuat riwayat"} onRetry={() => void loadLogs()} />
        ) : logs.length === 0 ? (
          <StateView kind="empty" title="Belum ada pemakaian" message="Catatan pemakaian akan muncul setelah Anda menjalankan alat." />
        ) : (
          <Card style={styles.logs}>
            {logs.map((log, index) => (
              <View key={log.id} style={index > 0 ? styles.logRow : undefined}>
                <View style={styles.logHead}>
                  <AppText variant="body" tone="ink">{log.toolId}</AppText>
                  <AppText variant="caption" tone={log.status === "success" ? "success" : "danger"}>
                    {log.status === "success" ? `+${log.usageAmount}` : "gagal, tidak dipotong"}
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted">
                  {log.createdAt ? new Date(log.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : "-"}
                </AppText>
              </View>
            ))}
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginTop: spacing.md },
  reset: { marginTop: spacing.xs },
  bars: { gap: spacing.lg, marginVertical: spacing.sm },
  section: { marginTop: spacing.xl, gap: spacing.md },
  logs: { gap: spacing.md },
  logRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.md },
  logHead: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm }
});
