export type AchievementConditionType =
  | "count"
  | "ratio"
  | "category"
  | "difficulty"
  | "streak"
  | "composite";

export type AchievementTier = "bronze" | "silver" | "gold" | "diamond";

export interface AchievementCondition {
  type: AchievementConditionType;
  dataField?: string;
  category?: string;
  difficulty?: string;
  target: number;
  operator?: "AND" | "OR";
  conditions?: AchievementCondition[];
}

export interface AchievementDefinition {
  id: string;
  category: string;
  type: string;
  title: string;
  description: string;
  icon?: string;
  iconColor?: string;
  rewardCoins: number;
  condition: AchievementCondition;
  tier: AchievementTier;
  isHidden: boolean;
  displayOrder: number;
  groupId?: string;
  groupTitle?: string;
  stage: number;
  nextAchievementId?: string;
}

export interface UserAchievement {
  id: string;
  title: string;
  description: string;
  icon?: string;
  iconColor?: string;
  rewardCoins: number;
  isCompleted: boolean;
  isAchieved: boolean;
  currentProgress: number;
  targetProgress: number;
  tier: AchievementTier;
  isHidden: boolean;
  groupId?: string;
  groupTitle?: string;
  stage: number;
  totalStages: number;
  nextAchievementId?: string;
  displayOrder: number;
}

export function parseAchievementDefinition(row: Record<string, unknown>): AchievementDefinition {
  const condition = (row.condition ?? {}) as Record<string, unknown>;
  return {
    id: String(row.id ?? ""),
    category: String(row.category ?? ""),
    type: String(row.type ?? ""),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    icon: row.icon ? String(row.icon) : undefined,
    iconColor: row.icon_color ? String(row.icon_color) : undefined,
    rewardCoins: Number(row.reward_coins ?? 0),
    condition: {
      type: String(condition.type ?? "count") as AchievementConditionType,
      dataField: condition.dataField ? String(condition.dataField) : undefined,
      category: condition.category ? String(condition.category) : undefined,
      difficulty: condition.difficulty ? String(condition.difficulty) : undefined,
      target: Number(condition.target ?? 0),
      operator: condition.operator ? (String(condition.operator) as "AND" | "OR") : undefined,
      conditions: Array.isArray(condition.conditions)
        ? (condition.conditions as Array<Record<string, unknown>>).map((item) => ({
            type: String(item.type ?? "count") as AchievementConditionType,
            dataField: item.dataField ? String(item.dataField) : undefined,
            category: item.category ? String(item.category) : undefined,
            difficulty: item.difficulty ? String(item.difficulty) : undefined,
            target: Number(item.target ?? 0),
          }))
        : undefined,
    },
    tier: String(row.tier ?? "bronze") as AchievementTier,
    isHidden: Boolean(row.is_hidden ?? false),
    displayOrder: Number(row.display_order ?? 0),
    groupId: row.group_id ? String(row.group_id) : undefined,
    groupTitle: row.group_title ? String(row.group_title) : undefined,
    stage: Number(row.stage ?? 1),
    nextAchievementId: row.next_achievement_id ? String(row.next_achievement_id) : undefined,
  };
}
