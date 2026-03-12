import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchAchievementDefinitions } from "../api/supabaseApi";
import type { AchievementDefinition } from "../models/achievement";
import type { UserProfile } from "../models/userProfile";

type AchievementTab = "inProgress" | "claimable" | "completed";
type AchievementItem = {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  currentProgress: number;
  targetProgress: number;
  isCompleted: boolean;
  isAchieved: boolean;
  tier: AchievementDefinition["tier"];
  isHidden: boolean;
  groupId?: string;
  groupTitle?: string;
  stage: number;
  totalStages: number;
  nextAchievementId?: string;
  displayOrder: number;
};

function getTotalSolved(profile: UserProfile | null): number {
  if (!profile) return 0;
  return Object.values(profile.quizStats.category).reduce((sum, item) => sum + Number(item.solved ?? 0), 0);
}

function getTotalEncountered(profile: UserProfile | null): number {
  if (!profile) return 0;
  return Object.values(profile.quizStats.category).reduce((sum, item) => sum + Number(item.encountered ?? 0), 0);
}

function calculateCountProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  if (!profile) return 0;
  const field = def.condition.dataField;
  if (!field) return 0;

  switch (field) {
    case "totalSolved":
      return getTotalSolved(profile);
    case "totalEncountered":
      return getTotalEncountered(profile);
    case "savedQuizbooksCount":
    case "savedQuizbooks":
      return profile.savedQuizbooks.length;
    case "myQuizbooksCount":
    case "myQuizbooks":
      return profile.myQuizbooks.length;
    case "playedQuizbooksCount":
    case "playedQuizbooks":
      return profile.playedQuizbooks.length;
    case "solvedQuizsCount":
    case "solvedQuizs":
      return profile.solvedQuizs.length;
    case "encounteredQuizsCount":
    case "encounteredQuizs":
      return profile.encounteredQuizs.length;
    case "coins":
      return profile.coins;
    case "achievementsCount":
    case "completedAchievements":
      return profile.achievements.completedAchievements.length;
    case "omegaEncountered":
      return Number(profile.quizStats.difficulty.omega?.encountered ?? 0);
    default:
      return 0;
  }
}

function calculateRatioProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  if (!profile) return 0;
  const field = def.condition.dataField;
  if (field !== "correctAnswerRate") return 0;
  const totalEncountered = getTotalEncountered(profile);
  if (totalEncountered <= 0) return 0;
  return (getTotalSolved(profile) / totalEncountered) * 100;
}

function calculateCategoryProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  if (!profile) return 0;
  const category = def.condition.category;
  if (!category) return 0;
  return Number(profile.quizStats.category[category]?.solved ?? 0);
}

function calculateDifficultyProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  if (!profile) return 0;
  const difficulty = def.condition.difficulty;
  if (!difficulty) return 0;
  return Number(profile.quizStats.difficulty[difficulty]?.solved ?? 0);
}

function calculateCompositeProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  const conditions = def.condition.conditions;
  if (!Array.isArray(conditions) || conditions.length === 0) return 0;
  const operator = def.condition.operator ?? "AND";

  const ratios = conditions.map((item) => {
    const wrapped: AchievementDefinition = {
      ...def,
      condition: item,
    };
    const target = Number(item.target ?? 0);
    if (target <= 0) return 0;
    const progress = calculateProgress(wrapped, profile);
    return Math.max(0, Math.min(1, progress / target));
  });

  if (ratios.length === 0) return 0;
  const ratio = operator === "OR" ? Math.max(...ratios) : Math.min(...ratios);
  return ratio * 100;
}

function calculateProgress(def: AchievementDefinition, profile: UserProfile | null): number {
  const type = def.condition.type;
  if (type === "count") return calculateCountProgress(def, profile);
  if (type === "ratio") return calculateRatioProgress(def, profile);
  if (type === "category") return calculateCategoryProgress(def, profile);
  if (type === "difficulty") return calculateDifficultyProgress(def, profile);
  if (type === "composite") return calculateCompositeProgress(def, profile);
  return 0;
}

function filterCurrentStageAchievements(items: AchievementItem[]): AchievementItem[] {
  const grouped = new Map<string, AchievementItem[]>();
  const nonGrouped: AchievementItem[] = [];

  for (const item of items) {
    if (item.groupId) {
      const group = grouped.get(item.groupId) ?? [];
      group.push(item);
      grouped.set(item.groupId, group);
      continue;
    }
    nonGrouped.push(item);
  }

  const result: AchievementItem[] = [];
  for (const groupItems of grouped.values()) {
    const sorted = [...groupItems].sort((a, b) => a.stage - b.stage);
    const current = sorted.find((item) => !item.isCompleted) ?? sorted[sorted.length - 1];
    result.push(current);
  }

  return [...result, ...nonGrouped].sort((a, b) => a.displayOrder - b.displayOrder);
}

export function useAchievements(profile: UserProfile | null) {
  const [definitions, setDefinitions] = useState<AchievementDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<AchievementTab>("inProgress");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setDefinitions(await fetchAchievementDefinitions());
    } catch (e) {
      setError(e instanceof Error ? e.message : "achievement load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visibleItems = useMemo(() => {
    const completedSet = new Set(profile?.achievements.completedAchievements ?? []);
    const stageCountByGroup = new Map<string, number>();
    for (const item of definitions) {
      if (!item.groupId) continue;
      stageCountByGroup.set(item.groupId, (stageCountByGroup.get(item.groupId) ?? 0) + 1);
    }

    const mapped = definitions.map((item) => {
      const currentProgress = calculateProgress(item, profile);
      const targetProgress = Number(item.condition.target ?? 0);
      const isCompleted = completedSet.has(item.id);
      const isAchieved = currentProgress >= targetProgress;
      const totalStages = item.groupId ? stageCountByGroup.get(item.groupId) ?? 1 : 1;
      return {
        id: item.id,
        title: item.title,
        description: item.description,
        rewardCoins: item.rewardCoins,
        currentProgress,
        targetProgress,
        isCompleted,
        isAchieved,
        tier: item.tier,
        isHidden: item.isHidden,
        groupId: item.groupId,
        groupTitle: item.groupTitle,
        stage: item.stage,
        totalStages,
        nextAchievementId: item.nextAchievementId,
        displayOrder: item.displayOrder,
      };
    });

    return filterCurrentStageAchievements(mapped);
  }, [definitions, profile]);

  const items = useMemo(() => {
    if (tab === "inProgress") {
      return visibleItems.filter((item) => !item.isCompleted || item.nextAchievementId != null);
    }
    if (tab === "claimable") {
      return visibleItems.filter((item) => item.isAchieved && !item.isCompleted);
    }
    return visibleItems.filter((item) => item.isCompleted && item.nextAchievementId == null);
  }, [tab, visibleItems]);

  const claimableItems = useMemo(() => {
    return visibleItems
      .filter((item) => item.isAchieved && !item.isCompleted)
      .map((item) => ({ id: item.id, title: item.title }));
  }, [visibleItems]);

  const claimableCount = useMemo(
    () => visibleItems.filter((item) => item.isAchieved && !item.isCompleted).length,
    [visibleItems]
  );

  return { loading, error, tab, setTab, items, claimableItems, claimableCount, refresh };
}
