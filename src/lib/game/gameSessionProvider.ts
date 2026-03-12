import { useMemo, useState } from "react";
import type { Quiz } from "../models/quiz";

export type GameMode = "solo" | "multi";
export type GamePhase = "loading" | "countdown" | "intro" | "playing" | "showAnswer" | "finished";
export type QuizEndReason = "none" | "correct" | "skip" | "timeout";

export type GameSession = {
  mode: GameMode;
  roomId?: string;
  quizbookId?: string;
  quizbookTitle?: string;
};

export type GameSessionState = {
  phase: GamePhase;
  quizzes: Quiz[];
  currentQuizIndex: number;
  totalQuizzes: number;
  correctCount: number;
  skippedCount: number;
  timeoutCount: number;
  solvedQuizIds: string[];
  chatMessages: Array<{ content: string; highLight?: boolean }>;
  revealedAnswers: string[];
  externalCorrect: boolean;
  voteTarget: number;
  skipCount: number;
  hintCount: number;
  syncMessage: string;
  readyCount: number;
  totalMembers: number;
  nextPending: boolean;
  liveScores: Array<{ name: string; score: number }>;
  submittingAnswer: boolean;
  submittingSkip: boolean;
  submittingHint: boolean;
  countdownSeconds: number;
  timeLeft: number;
  queuedTimeLeft: number;
  hintRevealed: boolean;
  skipProgress: string;
  hintProgress: string;
  canSkip: boolean;
  canHint: boolean;
  errorMessage: string;
  endReason: QuizEndReason;
};

export const initialGameSessionState: GameSessionState = {
  phase: "loading",
  quizzes: [],
  currentQuizIndex: 0,
  totalQuizzes: 0,
  correctCount: 0,
  skippedCount: 0,
  timeoutCount: 0,
  solvedQuizIds: [],
  chatMessages: [],
  revealedAnswers: [],
  externalCorrect: false,
  voteTarget: 0,
  skipCount: 0,
  hintCount: 0,
  syncMessage: "",
  readyCount: 0,
  totalMembers: 0,
  nextPending: false,
  liveScores: [],
  submittingAnswer: false,
  submittingSkip: false,
  submittingHint: false,
  countdownSeconds: 3,
  timeLeft: 0,
  queuedTimeLeft: 0,
  hintRevealed: false,
  skipProgress: "",
  hintProgress: "",
  canSkip: true,
  canHint: true,
  errorMessage: "",
  endReason: "none",
};

export function useGameSessionProvider() {
  const [session, setSession] = useState<GameSession | null>(null);
  const [state, setState] = useState<GameSessionState>(initialGameSessionState);

  return useMemo(
    () => ({
      session,
      state,
      startSession: (next: GameSession) => setSession(next),
      endSession: () => {
        setSession(null);
        setState(initialGameSessionState);
      },
      patchState: (patch: Partial<GameSessionState>) =>
        setState((prev) => ({ ...prev, ...patch })),
      resetState: () => setState(initialGameSessionState),
    }),
    [session, state]
  );
}
