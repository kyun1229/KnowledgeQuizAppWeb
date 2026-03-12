import { StartScreen } from "./StartScreen";

export function AppIntroScreen({ onStart }: { onStart: () => void }) {
  return <StartScreen onStart={onStart} />;
}
