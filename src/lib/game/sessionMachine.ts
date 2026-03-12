import type { Quiz } from "../models/quiz";
import type { GameSessionState } from "./gameSessionProvider";

function resolveVoteTarget(state: GameSessionState): number {
  if (state.voteTarget > 0) return state.voteTarget;
  const skipParts = String(state.skipProgress ?? "").split("/");
  const hintParts = String(state.hintProgress ?? "").split("/");
  const skipTarget = Number(skipParts.length > 1 ? skipParts[1] : 0);
  const hintTarget = Number(hintParts.length > 1 ? hintParts[1] : 0);
  return Math.max(0, Number.isFinite(skipTarget) ? skipTarget : 0, Number.isFinite(hintTarget) ? hintTarget : 0);
}

export function resetVoteProgress(state: GameSessionState): GameSessionState {
  const target = resolveVoteTarget(state);
  return {
    ...state,
    voteTarget: target,
    skipCount: 0,
    hintCount: 0,
    skipProgress: target > 0 ? `0/${target}` : "",
    hintProgress: target > 0 ? `0/${target}` : "",
  };
}

export function transitionPhase(state: GameSessionState, phase: GameSessionState["phase"]): GameSessionState {
  if (state.phase === phase) return state;
  return { ...state, phase };
}

export function applyQuizAtIndex(state: GameSessionState, index: number, quiz: Quiz): GameSessionState {
  const safeIndex = Math.max(0, index);
  const nextQuizzes = [...state.quizzes];
  while (nextQuizzes.length <= safeIndex) nextQuizzes.push(quiz);
  nextQuizzes[safeIndex] = quiz;
  return { ...state, quizzes: nextQuizzes, currentQuizIndex: safeIndex };
}

export function applyLoadedQuizzes(state: GameSessionState, quizzes: Quiz[]): GameSessionState {
  const safeIndex =
    quizzes.length > 0
      ? Math.min(Math.max(0, state.currentQuizIndex), quizzes.length - 1)
      : 0;
  return {
    ...state,
    quizzes,
    totalQuizzes: quizzes.length,
    currentQuizIndex: safeIndex,
  };
}

export function applyQuizOutSync(state: GameSessionState, index: number, timeLeft: number): GameSessionState {
  const quiz = state.quizzes[Math.max(0, index)];
  const nextTimeLeft = timeLeft > 0 ? Math.max(0, timeLeft) : Math.max(1, Number(quiz?.playTime ?? 60));
  return resetVoteProgress({
    ...state,
    phase: "intro",
    currentQuizIndex: Math.max(0, index),
    timeLeft: nextTimeLeft,
    queuedTimeLeft: nextTimeLeft,
    hintRevealed: false,
    revealedAnswers: [],
    externalCorrect: false,
    canHint: true,
    canSkip: true,
  });
}

export function applyCountdownStart(state: GameSessionState): GameSessionState {
  return { ...state, phase: "countdown", countdownSeconds: 3 };
}

export function applyIntroFinished(state: GameSessionState): GameSessionState {
  const quiz = state.quizzes[state.currentQuizIndex];
  if (!quiz) return { ...state, phase: "playing" };
  const nextTimeLeft = state.queuedTimeLeft > 0 ? state.queuedTimeLeft : Math.max(1, Number(quiz.playTime ?? 60));
  return {
    ...state,
    phase: "playing",
    timeLeft: nextTimeLeft,
    queuedTimeLeft: 0,
    hintRevealed: false,
    revealedAnswers: [],
    externalCorrect: false,
    canHint: true,
    canSkip: true,
    endReason: "none",
  };
}

export function applyStateSync(
  state: GameSessionState,
  input: {
    index: number;
    timeLeft: number;
    hintRevealed?: boolean;
    userSkipVoted?: boolean;
    userHintVoted?: boolean;
  }
): GameSessionState {
  const quiz = state.quizzes[Math.max(0, input.index)];
  const fallbackTimeLeft = Math.max(1, Number(quiz?.playTime ?? 60));
  const nextTimeLeft = input.timeLeft > 0 ? Math.max(0, input.timeLeft) : fallbackTimeLeft;
  const hintRevealed = Boolean(input.hintRevealed);
  return {
    ...state,
    phase: "playing",
    currentQuizIndex: Math.max(0, input.index),
    timeLeft: nextTimeLeft,
    queuedTimeLeft: 0,
    hintRevealed,
    revealedAnswers: [],
    externalCorrect: false,
    canSkip: !Boolean(input.userSkipVoted),
    canHint: !hintRevealed && !Boolean(input.userHintVoted),
    endReason: "none",
  };
}

export function tickCountdown(state: GameSessionState): GameSessionState {
  return { ...state, countdownSeconds: Math.max(0, state.countdownSeconds - 1) };
}

export function tickTimeLeft(state: GameSessionState): GameSessionState {
  return { ...state, timeLeft: Math.max(0, state.timeLeft - 1) };
}

export function applyHintReveal(state: GameSessionState): GameSessionState {
  return { ...state, hintRevealed: true, canHint: false };
}

export function resetHintForNextQuiz(state: GameSessionState): GameSessionState {
  return { ...state, hintRevealed: false, canHint: true };
}
