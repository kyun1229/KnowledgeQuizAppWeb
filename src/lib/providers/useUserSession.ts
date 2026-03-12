import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../supabase/client";

function getGuestUser(): User {
  const key = "kqa-guest-user-id";
  const existing = localStorage.getItem(key);
  const id = existing || crypto.randomUUID();
  if (!existing) {
    localStorage.setItem(key, id);
  }

  return {
    id,
    app_metadata: {},
    user_metadata: { nickname: "게스트" },
    aud: "authenticated",
    created_at: new Date().toISOString(),
    email: "guest@local.quiz",
  } as User;
}

export function useUserSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userNickname, setUserNickname] = useState("");
  const [isMember, setIsMember] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const fetchUserInfo = async (nextUser: User | null) => {
      if (!nextUser || !supabase) {
        if (!mounted) return;
        setUserNickname("");
        setIsMember(false);
        return;
      }

      const { data } = await supabase
        .from("user_profiles")
        .select("nickname")
        .eq("id", nextUser.id)
        .maybeSingle();

      if (!mounted) return;
      setUserNickname(String(data?.nickname ?? ""));
      setIsMember(true);
    };

    const bootstrap = async () => {
      if (!supabase) {
        const guestUser = getGuestUser();
        setSession(null);
        setUser(guestUser);
        setUserNickname("게스트");
        setIsMember(false);
        setLoading(false);
        return;
      }

      const result = await supabase.auth.getSession();
      if (!mounted) return;

      const nextSession = result.data.session ?? null;
      const nextUser = nextSession?.user ?? null;
      setSession(nextSession);
      setUser(nextUser);
      await fetchUserInfo(nextUser);
      setLoading(false);
    };

    void bootstrap();

    if (!supabase)
      return () => {
        mounted = false;
      };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUser = nextSession?.user ?? null;
      setSession(nextSession ?? null);
      setUser(nextUser);
      void fetchUserInfo(nextUser);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return {
    loading,
    session,
    user,
    userId: user?.id ?? "",
    userNickname,
    isMember,
    isAuthenticated: Boolean(user),
  };
}
