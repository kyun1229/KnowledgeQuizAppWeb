import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Quiz } from "../models/quiz";
import { initialGameSessionState, type GameSessionState } from "./gameSessionProvider";
import {
  applyCountdownStart,
  applyIntroFinished,
  applyLoadedQuizzes,
  applyQuizAtIndex,
  applyQuizOutSync,
  applyStateSync,
  resetVoteProgress,
  resetHintForNextQuiz,
  tickCountdown,
  tickTimeLeft,
  transitionPhase,
} from "./sessionMachine";

export type PlaySessionEvent =
  | { type: "phase"; phase: GameSessionState["phase"] }
  | { type: "loaded_quizzes"; quizzes: Quiz[] }
  | { type: "chat"; message: { content: string; highLight?: boolean } }
  | { type: "quiz_out"; index: number; timeLeft: number; quiz?: Quiz; totalQuizzes?: number }
  | { type: "quiz_started"; index: number; timeLeft: number }
  | { type: "state_sync"; index: number; timeLeft: number; quiz?: Quiz; totalQuizzes?: number; phase?: GameSessionState["phase"] }
  | { type: "countdown_start" }
  | { type: "countdown_finished" }
  | { type: "intro_finished" }
  | { type: "countdown_tick" }
  | { type: "time_tick" }
  | { type: "hint_reveal" }
  | { type: "next_quiz"; index: number; timeLeft: number }
  | {
      type: "vote_sync";
      skipCount: number;
      hintCount: number;
      voteTarget: number;
      hintRevealed?: boolean;
      userSkipVoted?: boolean;
      userHintVoted?: boolean;
    }
  | { type: "skip_voted"; current: number; target: number; userVoted?: boolean }
  | { type: "hint_voted"; current: number; target: number; userVoted?: boolean }
  | { type: "patch"; patch: Partial<GameSessionState> }
  | { type: "reset" };

export type SessionGameEvent =
  | { type: "phase"; phase: GameSessionState["phase"] }
  | { type: "all_connected" }
  | { type: "countdown_finished" }
  | { type: "intro_finished" }
  | { type: "show_answer"; reason?: GameSessionState["endReason"] }
  | { type: "chat"; content: string; highLight?: boolean }
  | { type: "waiting"; message: string; readyCount: number; totalMembers: number }
  | { type: "sync_message"; message: string; nextPending?: boolean }
  | { type: "set_live_scores"; scores: Array<{ name: string; score: number }> }
  | { type: "quiz_out"; index: number; timeLeft: number; quiz?: Quiz; totalQuizzes?: number }
  | { type: "quiz_started"; index: number; timeLeft: number }
  | {
      type: "state_sync";
      index: number;
      timeLeft: number;
      quiz?: Quiz;
      totalQuizzes?: number;
      phase?: GameSessionState["phase"];
      voteTarget: number;
      skipCount: number;
      hintCount: number;
      hintRevealed?: boolean;
      userSkipVoted?: boolean;
      userHintVoted?: boolean;
    }
  | { type: "hint" }
  | { type: "skip_voted"; current: number; target: number; userVoted?: boolean }
  | { type: "hint_voted"; current: number; target: number; userVoted?: boolean }
  | { type: "lock_actions" }
  | { type: "reset_votes" };

type UsePlaySessionMachineArgs = {
  screen: "auth" | "start" | "app" | "introduce" | "quiz-intro" | "playing" | "recommend" | "result";
  playMode?: "solo" | "multi";
  onSoloTimeout?: () => void;
  onShowAnswerElapsed?: () => void;
};

export function usePlaySessionMachine({ screen, playMode, onSoloTimeout, onShowAnswerElapsed }: UsePlaySessionMachineArgs) {
  const [playSessionState, setPlaySessionState] = useState<GameSessionState>(initialGameSessionState);
  const countdownStartedRef = useRef(false);
  const showAnswerDeadlineRef = useRef<number | null>(null);
  const onSoloTimeoutRef = useRef(onSoloTimeout);
  const onShowAnswerElapsedRef = useRef(onShowAnswerElapsed);

  useEffect(() => {
    onSoloTimeoutRef.current = onSoloTimeout;
  }, [onSoloTimeout]);

  useEffect(() => {
    onShowAnswerElapsedRef.current = onShowAnswerElapsed;
  }, [onShowAnswerElapsed]);

  const patchPlaySession = useCallback((patch: Partial<GameSessionState>) => {
    setPlaySessionState((prev) => ({ ...prev, ...patch }));
  }, []);

  const setPlayPhaseState = useCallback((phase: GameSessionState["phase"]) => {
    setPlaySessionState((prev) => transitionPhase(prev, phase));
  }, []);

  const resetPlaySession = useCallback(() => {
    setPlaySessionState(initialGameSessionState);
  }, []);

  const putQuizAt = useCallback((index: number, quiz: Quiz) => {
    setPlaySessionState((prev) => applyQuizAtIndex(prev, index, quiz));
  }, []);

  const syncQuizOut = useCallback((index: number, timeLeft: number) => {
    setPlaySessionState((prev) => applyQuizOutSync(prev, index, timeLeft));
  }, []);

  const loadQuizzes = useCallback((quizzes: Quiz[]) => {
    setPlaySessionState((prev) => applyLoadedQuizzes(prev, quizzes));
  }, []);

  const startCountdown = useCallback(() => {
    setPlaySessionState((prev) => applyCountdownStart(prev));
  }, []);

  const tickCountdownStep = useCallback(() => {
    setPlaySessionState((prev) => tickCountdown(prev));
  }, []);

  const tickTimeStep = useCallback(() => {
    setPlaySessionState((prev) => tickTimeLeft(prev));
  }, []);

  const moveToNextQuiz = useCallback((nextIndex: number, _nextTimeLeft: number) => {
    setPlaySessionState((prev) => {
      let next: GameSessionState = {
        ...prev,
        currentQuizIndex: nextIndex,
        phase: "intro",
        countdownSeconds: 0,
        canSkip: true,
        canHint: true,
        endReason: "none",
      };
      next = resetHintForNextQuiz(next);
      return next;
    });
  }, []);

  const dispatchPlaySessionEvent = useCallback((event: PlaySessionEvent) => {
    switch (event.type) {
      case "phase":
        setPlaySessionState((prev) => transitionPhase(prev, event.phase));
        return;
      case "loaded_quizzes":
        setPlaySessionState((prev) => applyLoadedQuizzes(prev, event.quizzes));
        return;
      case "chat":
        setPlaySessionState((prev) => ({
          ...prev,
          chatMessages: [event.message, ...prev.chatMessages].slice(0, 120),
        }));
        return;
      case "quiz_out":
        setPlaySessionState((prev) => {
          let next = prev;
          if (event.quiz && prev.quizzes.length === 0 && Number(event.totalQuizzes ?? 0) > 0) {
            next = applyLoadedQuizzes(prev, Array.from({ length: Number(event.totalQuizzes) }, () => event.quiz as Quiz));
          }
          const hadIndexChanged = prev.currentQuizIndex !== event.index;
          const currentQuiz = prev.quizzes[event.index];
          const incomingQuizId = event.quiz?.id ? String(event.quiz.id) : "";
          const currentQuizId = currentQuiz?.id ? String(currentQuiz.id) : "";
          const shouldResyncQuiz =
            hadIndexChanged ||
            prev.phase === "loading" ||
            (prev.phase !== "countdown" && incomingQuizId.length > 0 && incomingQuizId !== currentQuizId);
          if (event.quiz) next = applyQuizAtIndex(next, event.index, event.quiz);
          if (shouldResyncQuiz) {
            next = applyQuizOutSync(next, event.index, event.timeLeft);
          }
          return next;
        });
        return;
      case "state_sync":
        setPlaySessionState((prev) => {
          if (prev.phase === "showAnswer") {
            return prev;
          }
          let next = prev;
          if (event.quiz && prev.quizzes.length === 0 && Number(event.totalQuizzes ?? 0) > 0) {
            next = applyLoadedQuizzes(prev, Array.from({ length: Number(event.totalQuizzes) }, () => event.quiz as Quiz));
          }
          const keepCountdown = prev.phase === "countdown" && prev.countdownSeconds > 0 && event.index === 0;
          if (event.quiz) next = applyQuizAtIndex(next, event.index, event.quiz);
          if (!keepCountdown) {
            next = applyStateSync(next, {
              index: event.index,
              timeLeft: event.timeLeft,
              hintRevealed: false,
              userSkipVoted: false,
              userHintVoted: false,
            });
          } else {
            next = {
              ...next,
              currentQuizIndex: Math.max(0, event.index),
            };
          }
          return next;
        });
        return;
      case "quiz_started":
        setPlaySessionState((prev) => ({
          ...prev,
          phase: "playing",
          timeLeft: Math.max(0, event.timeLeft),
          queuedTimeLeft: 0,
          hintRevealed: false,
          canHint: true,
          canSkip: true,
          endReason: "none",
        }));
        return;
      case "countdown_start":
        setPlaySessionState((prev) => applyCountdownStart(prev));
        return;
      case "countdown_finished":
        setPlaySessionState((prev) => transitionPhase(prev, "intro"));
        return;
      case "intro_finished":
        setPlaySessionState((prev) => applyIntroFinished(prev));
        return;
      case "countdown_tick":
        setPlaySessionState((prev) => tickCountdown(prev));
        return;
      case "time_tick":
        setPlaySessionState((prev) => tickTimeLeft(prev));
        return;
      case "hint_reveal":
        setPlaySessionState((prev) => ({ ...prev, hintRevealed: true, canHint: false }));
        return;
      case "next_quiz":
        setPlaySessionState((prev) => {
          let next: GameSessionState = {
            ...prev,
            currentQuizIndex: event.index,
            phase: "intro",
            countdownSeconds: 0,
            revealedAnswers: [],
            externalCorrect: false,
            canSkip: true,
            canHint: true,
            endReason: "none",
          };
          next = resetHintForNextQuiz(next);
          return next;
        });
        return;
      case "vote_sync":
        setPlaySessionState((prev) => {
          const voteTarget = Math.max(0, Number(event.voteTarget ?? 0));
          const skipCount = Math.max(0, Number(event.skipCount ?? 0));
          const hintCount = Math.max(0, Number(event.hintCount ?? 0));
          const hintRevealed = Boolean(event.hintRevealed);
          const userSkipVoted = Boolean(event.userSkipVoted);
          const userHintVoted = Boolean(event.userHintVoted);
          return {
            ...prev,
            voteTarget,
            skipCount,
            hintCount,
            skipProgress: voteTarget > 0 ? `${skipCount}/${voteTarget}` : "",
            hintProgress: voteTarget > 0 ? `${hintCount}/${voteTarget}` : "",
            hintRevealed: hintRevealed || prev.hintRevealed,
            canSkip: !userSkipVoted,
            canHint: !hintRevealed && !userHintVoted,
          };
        });
        return;
      case "skip_voted":
        setPlaySessionState((prev) => {
          const target = Math.max(0, Number(event.target ?? 0));
          const current = Math.max(0, Number(event.current ?? 0));
          return {
            ...prev,
            voteTarget: target > 0 ? target : prev.voteTarget,
            skipCount: current,
            skipProgress: target > 0 ? `${current}/${target}` : prev.skipProgress,
            canSkip: event.userVoted === true ? false : prev.canSkip,
          };
        });
        return;
      case "hint_voted":
        setPlaySessionState((prev) => {
          const target = Math.max(0, Number(event.target ?? 0));
          const current = Math.max(0, Number(event.current ?? 0));
          return {
            ...prev,
            voteTarget: target > 0 ? target : prev.voteTarget,
            hintCount: current,
            hintProgress: target > 0 ? `${current}/${target}` : prev.hintProgress,
            canHint: event.userVoted === true ? false : prev.canHint,
          };
        });
        return;
      case "patch":
        setPlaySessionState((prev) => ({ ...prev, ...event.patch }));
        return;
      case "reset":
        setPlaySessionState(initialGameSessionState);
        return;
    }
  }, []);

  const dispatchGameEvent = useCallback((event: SessionGameEvent) => {
    switch (event.type) {
      case "phase":
        dispatchPlaySessionEvent({ type: "phase", phase: event.phase });
        return;
      case "all_connected":
        dispatchPlaySessionEvent({ type: "countdown_start" });
        return;
      case "countdown_finished":
        dispatchPlaySessionEvent({ type: "countdown_finished" });
        return;
      case "intro_finished":
        dispatchPlaySessionEvent({ type: "intro_finished" });
        return;
      case "show_answer":
        dispatchPlaySessionEvent({
          type: "patch",
          patch: {
            phase: "showAnswer",
            ...(event.reason ? { endReason: event.reason } : {}),
          },
        });
        return;
      case "chat":
        dispatchPlaySessionEvent({ type: "chat", message: { content: event.content, highLight: event.highLight } });
        return;
      case "waiting":
        dispatchPlaySessionEvent({
          type: "patch",
          patch: {
            syncMessage: event.message,
            readyCount: Math.max(0, Number(event.readyCount ?? 0)),
            totalMembers: Math.max(0, Number(event.totalMembers ?? 0)),
          },
        });
        return;
      case "sync_message":
        dispatchPlaySessionEvent({
          type: "patch",
          patch: {
            syncMessage: event.message,
            ...(typeof event.nextPending === "boolean" ? { nextPending: event.nextPending } : {}),
          },
        });
        return;
      case "set_live_scores":
        dispatchPlaySessionEvent({
          type: "patch",
          patch: { liveScores: event.scores },
        });
        return;
      case "quiz_out":
        dispatchPlaySessionEvent({
          type: "quiz_out",
          index: event.index,
          timeLeft: event.timeLeft,
          quiz: event.quiz,
          totalQuizzes: event.totalQuizzes,
        });
        return;
      case "quiz_started":
        dispatchPlaySessionEvent({
          type: "quiz_started",
          index: event.index,
          timeLeft: event.timeLeft,
        });
        return;
      case "state_sync":
        setPlaySessionState((prev) => {
          if (prev.phase === "showAnswer" && event.phase !== "showAnswer") {
            return prev;
          }
          let next = prev;
          if (event.quiz && prev.quizzes.length === 0 && Number(event.totalQuizzes ?? 0) > 0) {
            next = applyLoadedQuizzes(prev, Array.from({ length: Number(event.totalQuizzes) }, () => event.quiz as Quiz));
          }
          if (event.quiz) next = applyQuizAtIndex(next, event.index, event.quiz);
          const keepCountdown = prev.phase === "countdown" && prev.countdownSeconds > 0 && event.index === 0;
          if (keepCountdown) {
            return {
              ...next,
              currentQuizIndex: Math.max(0, event.index),
            };
          }
          if (event.phase === "intro") {
            next = applyQuizOutSync(next, event.index, event.timeLeft);
          } else if (event.phase === "showAnswer") {
            next = {
              ...next,
              currentQuizIndex: Math.max(0, event.index),
              phase: "showAnswer",
              timeLeft: Math.max(0, event.timeLeft),
            };
          } else {
            next = applyStateSync(next, {
              index: event.index,
              timeLeft: event.timeLeft,
              hintRevealed: event.hintRevealed,
              userSkipVoted: event.userSkipVoted,
              userHintVoted: event.userHintVoted,
            });
          }
          return {
            ...next,
            voteTarget: Math.max(0, Number(event.voteTarget ?? 0)),
            skipCount: Math.max(0, Number(event.skipCount ?? 0)),
            hintCount: Math.max(0, Number(event.hintCount ?? 0)),
            skipProgress: Number(event.voteTarget ?? 0) > 0 ? `${Math.max(0, Number(event.skipCount ?? 0))}/${Math.max(0, Number(event.voteTarget ?? 0))}` : "",
            hintProgress: Number(event.voteTarget ?? 0) > 0 ? `${Math.max(0, Number(event.hintCount ?? 0))}/${Math.max(0, Number(event.voteTarget ?? 0))}` : "",
          };
        });
        dispatchPlaySessionEvent({
          type: "vote_sync",
          voteTarget: event.voteTarget,
          skipCount: event.skipCount,
          hintCount: event.hintCount,
          hintRevealed: event.hintRevealed,
          userSkipVoted: event.userSkipVoted,
          userHintVoted: event.userHintVoted,
        });
        return;
      case "hint":
        dispatchPlaySessionEvent({ type: "hint_reveal" });
        return;
      case "skip_voted":
        dispatchPlaySessionEvent({
          type: "skip_voted",
          current: event.current,
          target: event.target,
          userVoted: event.userVoted,
        });
        return;
      case "hint_voted":
        dispatchPlaySessionEvent({
          type: "hint_voted",
          current: event.current,
          target: event.target,
          userVoted: event.userVoted,
        });
        return;
      case "lock_actions":
        dispatchPlaySessionEvent({ type: "patch", patch: { canSkip: false, canHint: false } });
        return;
      case "reset_votes":
        setPlaySessionState((prev) => ({
          ...resetVoteProgress(prev),
          hintRevealed: false,
          canSkip: true,
          canHint: true,
        }));
        return;
    }
  }, [dispatchPlaySessionEvent]);

  useEffect(() => {
    if (screen !== "playing") {
      countdownStartedRef.current = false;
      return;
    }
    if (playSessionState.phase !== "countdown") {
      countdownStartedRef.current = false;
      return;
    }

    if (playSessionState.countdownSeconds <= 0) {
      countdownStartedRef.current = false;
      dispatchPlaySessionEvent({ type: "countdown_finished" });
      return;
    }

    const delayMs = countdownStartedRef.current ? 1000 : 1200;
    countdownStartedRef.current = true;
    const timerId = window.setTimeout(() => {
      dispatchPlaySessionEvent({ type: "countdown_tick" });
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [dispatchPlaySessionEvent, playSessionState.countdownSeconds, playSessionState.phase, screen]);

  useEffect(() => {
    if (screen !== "playing") return;
    if (playSessionState.phase !== "playing") return;
    const quiz = playSessionState.quizzes[playSessionState.currentQuizIndex];
    if (!quiz) return;

    const hintTime = Math.floor(Math.max(1, Number(quiz.playTime ?? 60)) / 2);
    if (!playSessionState.hintRevealed && playSessionState.timeLeft === hintTime) {
      dispatchPlaySessionEvent({ type: "hint_reveal" });
    }

    if (playMode === "multi" && playSessionState.timeLeft <= 1) {
      return;
    }

    if (playSessionState.timeLeft <= 0) {
      if (playMode === "solo") {
        onSoloTimeoutRef.current?.();
      }
      return;
    }

    const timerId = window.setTimeout(() => {
      dispatchPlaySessionEvent({ type: "time_tick" });
    }, 1000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [
    dispatchPlaySessionEvent,
    playMode,
    playSessionState.currentQuizIndex,
    playSessionState.hintRevealed,
    playSessionState.phase,
    playSessionState.quizzes,
    playSessionState.timeLeft,
    screen,
  ]);

  useEffect(() => {
    if (screen !== "playing" || playSessionState.phase !== "showAnswer") {
      showAnswerDeadlineRef.current = null;
      return;
    }

    if (showAnswerDeadlineRef.current == null) {
      showAnswerDeadlineRef.current = Date.now() + 3000;
    }
    const remainingMs = Math.max(0, showAnswerDeadlineRef.current - Date.now());
    const timerId = window.setTimeout(() => {
      showAnswerDeadlineRef.current = null;
      onShowAnswerElapsedRef.current?.();
    }, remainingMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [playSessionState.phase, screen]);

  const currentQuizzes = playSessionState.quizzes;
  const currentQuizIndex = playSessionState.currentQuizIndex;
  const currentQuiz: Quiz | null = currentQuizzes[currentQuizIndex] ?? null;
  const playTimeLeft = playSessionState.timeLeft;
  const playCountdownSeconds = playSessionState.countdownSeconds;
  const playHintRevealed = playSessionState.hintRevealed;
  const playCanSkip = playSessionState.canSkip;
  const playCanHint = playSessionState.canHint;

  return useMemo(
    () => ({
      playSessionState,
      setPlaySessionState,
      patchPlaySession,
      setPlayPhaseState,
      resetPlaySession,
      putQuizAt,
      syncQuizOut,
      loadQuizzes,
      startCountdown,
      tickCountdownStep,
      tickTimeStep,
      moveToNextQuiz,
      dispatchPlaySessionEvent,
      dispatchGameEvent,
      currentQuizzes,
      currentQuizIndex,
      currentQuiz,
      playTimeLeft,
      playCountdownSeconds,
      playHintRevealed,
      playCanSkip,
      playCanHint,
    }),
    [
      currentQuiz,
      currentQuizIndex,
      currentQuizzes,
      patchPlaySession,
      putQuizAt,
      syncQuizOut,
      loadQuizzes,
      startCountdown,
      tickCountdownStep,
      tickTimeStep,
      moveToNextQuiz,
      dispatchPlaySessionEvent,
      dispatchGameEvent,
      playCanHint,
      playCanSkip,
      playCountdownSeconds,
      playHintRevealed,
      playSessionState,
      playTimeLeft,
      resetPlaySession,
      setPlayPhaseState,
    ]
  );
}
