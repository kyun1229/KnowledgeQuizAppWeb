import { useMemo } from "react";
import { useMainTabData } from "./mainTabProvider";

export function useAppStatsProvider(userId: string) {
  const { stats, loading, error, refresh } = useMainTabData(userId);
  return useMemo(
    () => ({
      stats,
      loading,
      error,
      refresh,
    }),
    [error, loading, refresh, stats]
  );
}
