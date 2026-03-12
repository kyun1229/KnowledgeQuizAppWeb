import { useCallback, useEffect, useState } from "react";
import {
  ensureUserProfile,
  fetchUserProfile,
  updateUserProfile,
} from "../api/supabaseApi";
import type { UserProfile } from "../models/userProfile";

export function useUserProfile(userId: string, fallbackNickname: string) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const loaded = (await fetchUserProfile(userId)) ?? (await ensureUserProfile(userId, fallbackNickname));
      setProfile(loaded);
    } catch (e) {
      setError(e instanceof Error ? e.message : "profile load failed");
    } finally {
      setLoading(false);
    }
  }, [userId, fallbackNickname]);

  const patch = useCallback(
    async (next: Partial<UserProfile>) => {
      if (!userId) return;
      const updated = await updateUserProfile(userId, next);
      setProfile(updated);
      return updated;
    },
    [userId]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { profile, loading, error, refresh, patch, setProfile };
}
