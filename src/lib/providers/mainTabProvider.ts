import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase/client";

export type MainTabStats = {
  totalQuizzes: number;
  totalQuizbooks: number;
  totalUsers: number;
};

export type MainTabAnnouncement = {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  type: string;
  style?: string;
  imageUrl?: string;
  createdAt: string;
};

export type DailyQuizbookLite = {
  id: string;
  title: string;
  questionCount: number;
  comment?: string;
};

function getDailyQuizbookId(date?: Date): string {
  const now = date ?? new Date();
  const year = now.getFullYear().toString().slice(-2);
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `daily_quizbook_${year}_${month}_${day}`;
}

async function fetchStats(): Promise<MainTabStats> {
  if (!supabase) return { totalQuizzes: 0, totalQuizbooks: 0, totalUsers: 0 };

  try {
    const rpc = await supabase.rpc("get_app_stats");
    if (!rpc.error && Array.isArray(rpc.data) && rpc.data.length > 0) {
      const row = rpc.data[0] as Record<string, unknown>;
      return {
        totalQuizzes: Number(row.total_quizzes ?? 0),
        totalQuizbooks: Number(row.total_quizbooks ?? 0),
        totalUsers: Number(row.total_users ?? 0),
      };
    }
  } catch {
    // fallback
  }

  const [quizsRes, quizBooksRes, usersRes] = await Promise.all([
    supabase.from("quizs").select("*", { count: "exact", head: true }),
    supabase.from("quiz_books").select("*", { count: "exact", head: true }),
    supabase.from("user_profiles").select("*", { count: "exact", head: true }),
  ]);

  return {
    totalQuizzes: quizsRes.count ?? 0,
    totalQuizbooks: quizBooksRes.count ?? 0,
    totalUsers: usersRes.count ?? 0,
  };
}

async function fetchAnnouncements(): Promise<MainTabAnnouncement[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("announcements")
    .select("id, title, subtitle, content, type, style, image_url, created_at")
    .order("priority", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(10);

  if (error || !data) return [];

  return (data as Array<Record<string, unknown>>).map((item) => ({
    id: String(item.id ?? crypto.randomUUID()),
    title: String(item.title ?? "공지사항"),
    subtitle: String(item.subtitle ?? ""),
    content: String(item.content ?? ""),
    type: String(item.type ?? "info"),
    style: item.style ? String(item.style) : undefined,
    imageUrl: item.image_url ? String(item.image_url) : undefined,
    createdAt: String(item.created_at ?? ""),
  }));
}

async function fetchDailyQuizbook(): Promise<DailyQuizbookLite | null> {
  if (!supabase) return null;
  const dailyId = getDailyQuizbookId();
  const { data, error } = await supabase
    .from("quiz_books")
    .select("qbid, title, how_many_quizs, comment")
    .eq("qbid", dailyId)
    .maybeSingle();

  if (error || !data) return null;

  const row = data as Record<string, unknown>;
  return {
    id: String(row.qbid ?? dailyId),
    title: String(row.title ?? "오늘의 퀴즈북"),
    questionCount: Number(row.how_many_quizs ?? 0),
    comment: row.comment ? String(row.comment) : undefined,
  };
}

async function fetchHasPlayedToday(userId: string): Promise<boolean> {
  if (!supabase || !userId) return false;
  const todayId = getDailyQuizbookId();
  const { data, error } = await supabase
    .from("user_profiles")
    .select("played_quizbooks")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return false;
  const played = (data as { played_quizbooks?: unknown }).played_quizbooks;
  if (!Array.isArray(played)) return false;
  return played.some((item) => String(item) === todayId);
}

export function useMainTabData(userId: string) {
  const [stats, setStats] = useState<MainTabStats>({
    totalQuizzes: 0,
    totalQuizbooks: 0,
    totalUsers: 0,
  });
  const [announcements, setAnnouncements] = useState<MainTabAnnouncement[]>([]);
  const [dailyQuizbook, setDailyQuizbook] = useState<DailyQuizbookLite | null>(null);
  const [hasPlayedToday, setHasPlayedToday] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsData, announcementData, dailyData, played] = await Promise.all([
        fetchStats(),
        fetchAnnouncements(),
        fetchDailyQuizbook(),
        fetchHasPlayedToday(userId),
      ]);
      setStats(statsData);
      setAnnouncements(announcementData);
      setDailyQuizbook(dailyData);
      setHasPlayedToday(played);
    } catch (e) {
      const message = e instanceof Error ? e.message : "메인 탭 데이터를 불러오지 못했습니다.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    stats,
    announcements,
    dailyQuizbook,
    hasPlayedToday,
    loading,
    error,
    refresh,
  };
}
