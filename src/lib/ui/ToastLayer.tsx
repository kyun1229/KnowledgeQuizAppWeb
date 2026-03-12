import { useEffect, useState } from "react";
import type { AppNotification } from "../models/appNotification";
import { useNotifications } from "../state/notificationContext";

const TOAST_EXIT_DURATION_MS = 180;

export function ToastLayer() {
  const { currentToast, dismissCurrentToast } = useNotifications();
  const [renderedToast, setRenderedToast] = useState<AppNotification | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    if (currentToast) {
      setRenderedToast(currentToast);
      setIsClosing(false);
      return;
    }

    if (!renderedToast) return;

    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setRenderedToast(null);
      setIsClosing(false);
    }, TOAST_EXIT_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [currentToast, renderedToast]);

  useEffect(() => {
    if (!currentToast) return;
    const timer = window.setTimeout(() => dismissCurrentToast(), 2200);
    return () => window.clearTimeout(timer);
  }, [currentToast, dismissCurrentToast]);

  if (!renderedToast) return null;

  return (
    <div className={isClosing ? "toast-root is-closing" : "toast-root"} role="status" aria-live="polite">
      <div className={isClosing ? "toast-card is-closing" : "toast-card"}>
        <div className="toast-title">{renderedToast.title}</div>
        <div className="toast-message">{renderedToast.message}</div>
        <button className="toast-close" onClick={dismissCurrentToast} aria-label="toast close">
          닫기
        </button>
      </div>
    </div>
  );
}
