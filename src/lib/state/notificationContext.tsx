import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import {
  AppNotification,
  buildAchievementNotification,
  buildInfoNotification,
} from "../models/appNotification";

type NotificationContextValue = {
  notifications: AppNotification[];
  currentToast: AppNotification | null;
  unreadCount: number;
  addNotification: (notification: AppNotification) => void;
  addInfo: (title: string, message: string) => void;
  addAchievement: (achievementId: string, achievementTitle: string, rewardCoins: number) => void;
  dismissCurrentToast: () => void;
  markAsRead: (notificationId: string) => void;
  markAllAsRead: () => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [currentToast, setCurrentToast] = useState<AppNotification | null>(null);

  const addNotification = useCallback((notification: AppNotification) => {
    setNotifications((prev) => [notification, ...prev]);
    if (["normal", "high", "critical"].includes(notification.priority)) {
      setCurrentToast(notification);
    }
  }, []);

  const addInfo = useCallback(
    (title: string, message: string) => addNotification(buildInfoNotification({ title, message })),
    [addNotification]
  );

  const addAchievement = useCallback(
    (achievementId: string, achievementTitle: string, rewardCoins: number) =>
      addNotification(
        buildAchievementNotification({ achievementId, achievementTitle, rewardCoins })
      ),
    [addNotification]
  );

  const dismissCurrentToast = useCallback(() => {
    setCurrentToast(null);
  }, []);

  const markAsRead = useCallback((notificationId: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === notificationId ? { ...item, isRead: true } : item))
    );
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.isRead).length,
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      currentToast,
      unreadCount,
      addNotification,
      addInfo,
      addAchievement,
      dismissCurrentToast,
      markAsRead,
      markAllAsRead,
    }),
    [
      notifications,
      currentToast,
      unreadCount,
      addNotification,
      addInfo,
      addAchievement,
      dismissCurrentToast,
      markAsRead,
      markAllAsRead,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }
  return context;
}
