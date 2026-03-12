export type ToastLevel = "success" | "error" | "info" | "warning";

export type ToastDispatcher = (payload: {
  title: string;
  message: string;
  level?: ToastLevel;
}) => void;

export function showSuccess(dispatch: ToastDispatcher, message: string): void {
  dispatch({ title: "성공", message, level: "success" });
}

export function showError(dispatch: ToastDispatcher, message: string): void {
  dispatch({ title: "오류", message, level: "error" });
}

export function showInfo(dispatch: ToastDispatcher, message: string): void {
  dispatch({ title: "안내", message, level: "info" });
}

export function showWarning(dispatch: ToastDispatcher, message: string): void {
  dispatch({ title: "경고", message, level: "warning" });
}
