import { useMemo } from "react";
import { useMainTabData } from "./mainTabProvider";

export function useDailyQuizbookProvider(userId: string) {
  const { dailyQuizbook, hasPlayedToday, loading, error, refresh } = useMainTabData(userId);
  return useMemo(
    () => ({
      dailyQuizbook,
      hasPlayedToday,
      loading,
      error,
      refresh,
    }),
    [dailyQuizbook, error, hasPlayedToday, loading, refresh]
  );
}
