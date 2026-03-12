import { useMemo } from "react";
import { useMainTabData } from "./mainTabProvider";

export function useAnnouncementProvider(userId: string) {
  const { announcements, loading, error, refresh } = useMainTabData(userId);
  return useMemo(
    () => ({
      announcements,
      loading,
      error,
      refresh,
    }),
    [announcements, error, loading, refresh]
  );
}
