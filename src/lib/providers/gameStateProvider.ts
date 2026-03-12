import { useMemo, useState } from "react";

export type GamePhase = "idle" | "waiting" | "playing" | "ended";

export function useGameStateProvider() {
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [repeating, setRepeating] = useState(false);

  return useMemo(
    () => ({
      phase,
      setPhase,
      repeating,
      setRepeating,
    }),
    [phase, repeating]
  );
}
