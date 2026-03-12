export type NavigationAction = () => void;

export function runWithFadeTransition(action: NavigationAction, durationMs = 250): void {
  window.setTimeout(() => {
    action();
  }, Math.max(0, durationMs));
}
