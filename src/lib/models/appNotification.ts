export type NotificationType =
  | "achievement"
  | "reward"
  | "urgent"
  | "info"
  | "update"
  | "event";

export type NotificationPriority = "low" | "normal" | "high" | "critical";

export interface AppNotification {
  id: string;
  type: NotificationType;
  priority: NotificationPriority;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  createdAt: string;
  isRead: boolean;
  icon?: string;
  iconColor?: string;
}

export function buildInfoNotification(input: {
  title: string;
  message: string;
  data?: Record<string, unknown>;
}): AppNotification {
  return {
    id: `notif_info_${Date.now()}`,
    type: "info",
    priority: "normal",
    title: input.title,
    message: input.message,
    data: input.data,
    createdAt: new Date().toISOString(),
    isRead: false,
    icon: "info",
    iconColor: "#3B82F6",
  };
}

export function buildAchievementNotification(input: {
  achievementId: string;
  achievementTitle: string;
  rewardCoins: number;
}): AppNotification {
  return {
    id: `notif_ach_${Date.now()}`,
    type: "achievement",
    priority: "high",
    title: "도전과제 달성!",
    message: `${input.achievementTitle} 달성! 보상을 받아가세요.`,
    data: {
      achievementId: input.achievementId,
      rewardCoins: input.rewardCoins,
    },
    createdAt: new Date().toISOString(),
    isRead: false,
    icon: "emoji_events",
    iconColor: "#FFD700",
  };
}
