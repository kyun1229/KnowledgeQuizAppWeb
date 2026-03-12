import { supabase } from "../supabase/client";
import { parseAchievementDefinition } from "../models/achievement";
import { parseAnnouncement } from "../models/announcement";
import { parseQuiz, quizToRow, type Quiz } from "../models/quiz";
import { parseQuizbook, type Quizbook } from "../models/quizbook";
import {
  emptyUserProfile,
  parseUserProfile,
  type QuizStats,
  type UserProfile,
} from "../models/userProfile";

export type AppStats = {
  totalQuizzes: number;
  totalQuizbooks: number;
  totalUsers: number;
};

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

export function getDailyQuizbookId(date?: Date): string {
  const now = date ?? new Date();
  const year = now.getFullYear().toString().slice(-2);
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `daily_quizbook_${year}_${month}_${day}`;
}

export async function fetchAnnouncements() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("announcements")
    .select("*")
    .order("priority", { ascending: false })
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseAnnouncement);
}

export async function fetchAppStats(): Promise<AppStats> {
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
    // fallback below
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

export async function fetchQuizStatsByDifficulty(): Promise<Record<string, number>> {
  if (!supabase) return {};

  try {
    const rpc = await supabase.rpc("get_quiz_stats_by_difficulty");
    if (!rpc.error && Array.isArray(rpc.data)) {
      const out: Record<string, number> = {};
      for (const item of rpc.data as Array<Record<string, unknown>>) {
        out[String(item.difficulty ?? "unknown")] = Number(item.count ?? 0);
      }
      return out;
    }
  } catch {
    // fallback below
  }

  const { data, error } = await supabase.from("quizs").select("difficulty");
  if (error || !data) return {};

  const out: Record<string, number> = {};
  for (const row of data as Array<Record<string, unknown>>) {
    const key = String(row.difficulty ?? "unknown");
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export async function fetchQuizStatsByCategory(): Promise<Record<string, number>> {
  if (!supabase) return {};

  try {
    const rpc = await supabase.rpc("get_quiz_stats_by_category");
    if (!rpc.error && Array.isArray(rpc.data)) {
      const out: Record<string, number> = {};
      for (const item of rpc.data as Array<Record<string, unknown>>) {
        out[String(item.category ?? "unknown")] = Number(item.count ?? 0);
      }
      return out;
    }
  } catch {
    // fallback below
  }

  const { data, error } = await supabase.from("quizs").select("category");
  if (error || !data) return {};

  const out: Record<string, number> = {};
  for (const row of data as Array<Record<string, unknown>>) {
    const key = String(row.category ?? "unknown");
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

export async function fetchDailyQuizbook() {
  if (!supabase) return null;
  const dailyId = getDailyQuizbookId();
  const { data, error } = await supabase.from("quiz_books").select("*").eq("qbid", dailyId).maybeSingle();
  if (error || !data) return null;
  return parseQuizbook(data as Record<string, unknown>);
}

export async function fetchQuizbooks(): Promise<Quizbook[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("quiz_books")
    .select("*")
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });

  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseQuizbook);
}

export async function fetchQuizbooksPaginated(input: {
  page: number;
  pageSize: number;
  type: "official" | "all" | "my";
  userId?: string;
  searchQuery?: string;
  searchType?: "title" | "category" | "creator";
}): Promise<{ quizbooks: Quizbook[]; hasMore: boolean }> {
  if (!supabase) return { quizbooks: [], hasMore: false };

  let query = supabase.from("quiz_books").select("*").eq("is_deleted", false);

  if (input.type === "official") query = query.eq("is_official", true).eq("is_public", true);
  if (input.type === "all") query = query.eq("is_official", false).eq("is_public", true);
  if (input.type === "my" && input.userId) query = query.eq("uid", input.userId);

  if (input.searchQuery) {
    const keyword = input.searchQuery.trim();
    if (keyword) {
      if (input.searchType === "creator") query = query.ilike("user_name", `%${keyword}%`);
      else if (input.searchType === "category") query = query.contains("tags", [keyword]);
      else query = query.ilike("title", `%${keyword}%`);
    }
  }

  const from = input.page * input.pageSize;
  const to = from + input.pageSize - 1;
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error || !data) return { quizbooks: [], hasMore: false };

  const list = (data as Array<Record<string, unknown>>).map(parseQuizbook);
  return { quizbooks: list, hasMore: list.length === input.pageSize };
}

export async function fetchUserQuizbooks(userId: string): Promise<Quizbook[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("quiz_books")
    .select("*")
    .eq("uid", userId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseQuizbook);
}

export async function fetchSavedQuizbooks(ids: string[]): Promise<Quizbook[]> {
  if (!supabase || ids.length === 0) return [];
  const { data, error } = await supabase
    .from("quiz_books")
    .select("*")
    .in("qbid", ids)
    .eq("is_deleted", false);
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseQuizbook);
}

export async function fetchQuizbookById(quizbookId: string): Promise<Quizbook | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("quiz_books").select("*").eq("qbid", quizbookId).maybeSingle();
  if (error || !data) return null;
  return parseQuizbook(data as Record<string, unknown>);
}

export async function incrementQuizbookRecommendedCount(quizbookId: string, delta: number): Promise<void> {
  if (!supabase) return;
  if (!quizbookId || delta <= 0) return;

  const { data, error } = await supabase
    .from("quiz_books")
    .select("how_many_recommended")
    .eq("qbid", quizbookId)
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message ?? "quizbook not found");
  }

  const current = Number((data as Record<string, unknown>).how_many_recommended ?? 0);
  const { error: updateError } = await supabase
    .from("quiz_books")
    .update({ how_many_recommended: current + delta })
    .eq("qbid", quizbookId);

  if (updateError) {
    throw new Error(updateError.message);
  }
}

export async function createQuizbook(input: {
  title: string;
  uid: string;
  userName: string;
  comment?: string;
  tags?: string[];
  isPublic?: boolean;
  howManyQuizs?: number;
}): Promise<Quizbook> {
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("quiz_books")
    .insert({
      title: input.title,
      uid: input.uid,
      user_name: input.userName,
      comment: input.comment ?? "",
      tags: input.tags ?? [],
      is_public: input.isPublic ?? false,
      is_official: false,
      is_certified: false,
      how_many_quizs: input.howManyQuizs ?? 0,
      is_deleted: false,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "create quizbook failed");
  }

  return parseQuizbook(data as Record<string, unknown>);
}

export async function createQuizzes(input: { quizbookId: string; quizzes: Quiz[] }): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured");
  if (!input.quizbookId) throw new Error("quizbookId is required");
  if (!input.quizzes.length) throw new Error("at least one quiz is required");

  const payload = input.quizzes.map((quiz) => ({
    ...quizToRow({ ...quiz, qbid: input.quizbookId }),
    is_official: false,
  }));

  const { error } = await supabase.from("quizs").insert(payload);
  if (error) throw new Error(error.message);
}

export async function deleteMyQuizbook(quizbookId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured");
  if (!quizbookId) throw new Error("quizbookId is required");

  const { error } = await supabase
    .from("quiz_books")
    .update({ is_deleted: true })
    .eq("qbid", quizbookId);

  if (error) throw new Error(error.message);
}

export async function fetchQuizzesByQuizbookId(quizbookId: string): Promise<Quiz[]> {
  if (!supabase) return [];

  if (quizbookId === "all_random_official") {
    const { data, error } = await supabase.from("quizs").select("*").eq("is_official", true);
    if (error || !data) return [];
    const shuffled = [...(data as Array<Record<string, unknown>>)].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 50).map(parseQuiz);
  }

  const { data, error } = await supabase.from("quizs").select("*").eq("qbid", quizbookId);
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseQuiz);
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle();
  if (error || !data) return null;
  return parseUserProfile(data as Record<string, unknown>);
}

export async function createUserProfile(profile: UserProfile): Promise<UserProfile> {
  if (!supabase) return profile;
  const payload = {
    id: profile.id,
    nickname: profile.nickname,
    saved_quizbooks: profile.savedQuizbooks,
    my_quizbooks: profile.myQuizbooks,
    played_quizbooks: profile.playedQuizbooks,
    solved_quizs: profile.solvedQuizs,
    encountered_quizs: profile.encounteredQuizs,
    coins: profile.coins,
    achievements: {
      completed_achievements: profile.achievements.completedAchievements,
      achievements_progress: profile.achievements.achievementsProgress,
    },
    quiz_stats: profile.quizStats,
    is_admin: profile.isAdmin,
  };

  const { data, error } = await supabase.from("user_profiles").insert(payload).select("*").single();
  if (error || !data) throw new Error(error?.message ?? "create profile failed");
  return parseUserProfile(data as Record<string, unknown>);
}

export async function updateUserProfile(userId: string, patch: Partial<UserProfile>): Promise<UserProfile> {
  if (!supabase) throw new Error("Supabase is not configured");

  const payload: Record<string, unknown> = {};
  if (patch.nickname != null) payload.nickname = patch.nickname;
  if (patch.savedQuizbooks != null) payload.saved_quizbooks = patch.savedQuizbooks;
  if (patch.myQuizbooks != null) payload.my_quizbooks = patch.myQuizbooks;
  if (patch.playedQuizbooks != null) payload.played_quizbooks = patch.playedQuizbooks;
  if (patch.solvedQuizs != null) payload.solved_quizs = patch.solvedQuizs;
  if (patch.encounteredQuizs != null) payload.encountered_quizs = patch.encounteredQuizs;
  if (patch.coins != null) payload.coins = patch.coins;
  if (patch.achievements != null) {
    payload.achievements = {
      completed_achievements: patch.achievements.completedAchievements,
      achievements_progress: patch.achievements.achievementsProgress,
    };
  }
  if (patch.quizStats != null) payload.quiz_stats = patch.quizStats;
  if (patch.isAdmin != null) payload.is_admin = patch.isAdmin;

  const { data, error } = await supabase
    .from("user_profiles")
    .update(payload)
    .eq("id", userId)
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message ?? "update profile failed");
  return parseUserProfile(data as Record<string, unknown>);
}

export async function ensureUserProfile(userId: string, fallbackNickname: string): Promise<UserProfile> {
  const existing = await fetchUserProfile(userId);
  if (existing) return existing;
  return createUserProfile(emptyUserProfile(userId, fallbackNickname));
}

export async function fetchAchievementDefinitions() {
  if (!supabase) return [];
  const { data, error } = await supabase.from("achievements").select("*").order("display_order", { ascending: true });
  if (error || !data) return [];
  return (data as Array<Record<string, unknown>>).map(parseAchievementDefinition);
}

export async function fetchHasTodayPlayed(userId: string): Promise<boolean> {
  if (!supabase || !userId) return false;
  const { data, error } = await supabase.from("user_profiles").select("played_quizbooks").eq("id", userId).maybeSingle();
  if (error || !data) return false;
  const today = getDailyQuizbookId();
  const list = (data as { played_quizbooks?: unknown }).played_quizbooks;
  if (!Array.isArray(list)) return false;
  return list.some((item) => String(item) === today);
}

export async function updateQuizStats(userId: string, quizStats: QuizStats): Promise<UserProfile> {
  return updateUserProfile(userId, { quizStats });
}
