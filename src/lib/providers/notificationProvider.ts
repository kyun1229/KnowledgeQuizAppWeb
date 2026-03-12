import { useNotifications } from "../state/notificationContext";

export function useNotificationProvider() {
  return useNotifications();
}
