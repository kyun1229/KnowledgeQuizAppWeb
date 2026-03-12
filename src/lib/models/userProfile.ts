export interface CategoryStats {
  solved: number;
  encountered: number;
}

export interface QuizStats {
  category: Record<string, CategoryStats>;
  difficulty: Record<string, CategoryStats>;
}

export interface AchievementsState {
  completedAchievements: string[];
  achievementsProgress: Record<string, unknown>;
}

export interface UserProfile {
  id: string;
  nickname: string;
  createdAt: string;
  savedQuizbooks: string[];
  myQuizbooks: string[];
  playedQuizbooks: string[];
  solvedQuizs: string[];
  encounteredQuizs: string[];
  coins: number;
  achievements: AchievementsState;
  quizStats: QuizStats;
  isAdmin: boolean;
}

export function emptyUserProfile(userId: string, nickname: string): UserProfile {
  return {
    id: userId,
    nickname,
    createdAt: new Date().toISOString(),
    savedQuizbooks: [],
    myQuizbooks: [],
    playedQuizbooks: [],
    solvedQuizs: [],
    encounteredQuizs: [],
    coins: 0,
    achievements: {
      completedAchievements: [],
      achievementsProgress: {},
    },
    quizStats: {
      category: {},
      difficulty: {},
    },
    isAdmin: false,
  };
}

export function parseUserProfile(row: Record<string, unknown>): UserProfile {
  const achievementsRaw =
    row.achievements && typeof row.achievements === "object"
      ? (row.achievements as Record<string, unknown>)
      : {};

  const quizStatsRaw =
    row.quiz_stats && typeof row.quiz_stats === "object"
      ? (row.quiz_stats as Record<string, unknown>)
      : {};

  return {
    id: String(row.id ?? ""),
    nickname: String(row.nickname ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    savedQuizbooks: Array.isArray(row.saved_quizbooks)
      ? row.saved_quizbooks.map((item) => String(item))
      : [],
    myQuizbooks: Array.isArray(row.my_quizbooks)
      ? row.my_quizbooks.map((item) => String(item))
      : [],
    playedQuizbooks: Array.isArray(row.played_quizbooks)
      ? row.played_quizbooks.map((item) => String(item))
      : [],
    solvedQuizs: Array.isArray(row.solved_quizs)
      ? row.solved_quizs.map((item) => String(item))
      : [],
    encounteredQuizs: Array.isArray(row.encountered_quizs)
      ? row.encountered_quizs.map((item) => String(item))
      : [],
    coins: Number(row.coins ?? 0),
    achievements: {
      completedAchievements: Array.isArray(achievementsRaw.completed_achievements)
        ? (achievementsRaw.completed_achievements as unknown[]).map((item) => String(item))
        : [],
      achievementsProgress:
        achievementsRaw.achievements_progress &&
        typeof achievementsRaw.achievements_progress === "object"
          ? (achievementsRaw.achievements_progress as Record<string, unknown>)
          : {},
    },
    quizStats: {
      category:
        quizStatsRaw.category && typeof quizStatsRaw.category === "object"
          ? (quizStatsRaw.category as Record<string, CategoryStats>)
          : {},
      difficulty:
        quizStatsRaw.difficulty && typeof quizStatsRaw.difficulty === "object"
          ? (quizStatsRaw.difficulty as Record<string, CategoryStats>)
          : {},
    },
    isAdmin: Boolean(row.is_admin ?? false),
  };
}
