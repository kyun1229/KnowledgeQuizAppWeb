import { useCallback } from "react";
import { checkAnswer, fetchRoomQuizzes, voteHint, voteSkip } from "../../lib/api/quizApi";
import { dispatchMultiCommand } from "../../lib/game/multiPlayerAdapter";
import { withRetry } from "../../lib/utils/retry";
import type { Quiz } from "../../lib/models/quiz";
import type { SessionGameEvent } from "../../lib/game/usePlaySessionMachine";
import type { PlayResult } from "../components/PlayScreens";

type PlayMode = "solo" | "multi";
type PlayContextLike = { mode: PlayMode; quizbook: { id: string; title: string }; roomId?: string; isHost?: boolean } | null;
type LoadPlayContext = NonNullable<PlayContextLike> & { sendReady?: boolean };

type Args = {
  dbProfile: { playedQuizbooks: string[] } | null;
  playContext: PlayContextLike;
  playPhase: string;
  playEndReason: string;
  currentQuiz: Quiz | null;
  currentQuizIndex: number;
  currentQuizzes: Quiz[];
  playCorrectCount: number;
  playSolvedQuizIds: string[];
  playSkippedCount: number;
  playTimeoutCount: number;
  playUserUid: string;
  playInput: string;
  playCountdownSeconds: number;
  playHintRevealed: boolean;
  playCanSkip: boolean;
  playCanHint: boolean;
  multiSubmittingAnswer: boolean;
  multiSubmittingSkip: boolean;
  multiSubmittingHint: boolean;
  multiNextPending: boolean;
  playSessionState: { skipCount: number; hintCount: number; voteTarget: number };
  profileNickname: string;
  setPlayContext: React.Dispatch<React.SetStateAction<any>>;
  setPlayInput: React.Dispatch<React.SetStateAction<string>>;
  setPlayResult: React.Dispatch<React.SetStateAction<PlayResult | null>>;
  setPlayLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setPlayError: React.Dispatch<React.SetStateAction<string>>;
  setScreen: React.Dispatch<React.SetStateAction<"auth" | "start" | "app" | "introduce" | "quiz-intro" | "playing" | "recommend" | "result">>;
  setRecommendCount: React.Dispatch<React.SetStateAction<number>>;
  setRecommendSaving: React.Dispatch<React.SetStateAction<boolean>>;
  setPlayRewardApplied: React.Dispatch<React.SetStateAction<boolean>>;
  setMultiLeaderboard: React.Dispatch<React.SetStateAction<Array<{ name: string; score: number }>>>;
  resetPlaySession: () => void;
  loadQuizzes: (quizzes: Quiz[]) => void;
  startCountdown: () => void;
  moveToNextQuiz: (nextIndex: number, nextTimeLeft: number) => void;
  patchPlaySession: (patch: Record<string, unknown>) => void;
  dispatchGameEvent: (event: SessionGameEvent) => void;
  addInfo: (title: string, message: string) => void;
  stopPlayAudio: () => void;
  fetchQuizzesByQuizbookId: (quizbookId: string) => Promise<Quiz[]>;
  toErrorMessage: (error: unknown) => string;
  normalizeAnswer: (value: string) => string;
  isDailyQuizbookId: (quizbookId: string) => boolean;
  mergeUniqueStrings: (...lists: string[][]) => string[];
  buildResultStatRows: (
    quizzes: Quiz[],
    solvedIds: string[],
    keySelector: (quiz: Quiz) => string
  ) => Array<{ key: string; solved: number; total: number }>;
  playCountdownShownRef: React.MutableRefObject<boolean>;
  playCountdownSfxPlayedRef: React.MutableRefObject<boolean>;
  multiGameOverHandledRef: React.MutableRefObject<boolean>;
  multiLastQuizIndexRef: React.MutableRefObject<number>;
  multiResolvedQuizIndicesRef: React.MutableRefObject<Set<number>>;
};

export function usePlayFlowActions(args: Args) {
  const loadPlaySession = useCallback(
    async (contextOverride?: LoadPlayContext) => {
      const context = (contextOverride ?? args.playContext) as LoadPlayContext | null;
      if (!context) return;
      args.stopPlayAudio();
      args.setPlayLoading(true);
      args.setPlayError("");
      try {
        const loaded =
          context.mode === "multi" && context.roomId
            ? await fetchRoomQuizzes(context.roomId)
            : await args.fetchQuizzesByQuizbookId(context.quizbook.id);
        if (loaded.length === 0) {
          args.setPlayError("퀴즈를 불러오지 못했습니다.");
          return;
        }
        args.loadQuizzes(loaded);
        args.setPlayInput("");
        args.patchPlaySession({ revealedAnswers: [], externalCorrect: false });
        args.patchPlaySession({ correctCount: 0, skippedCount: 0, timeoutCount: 0 });
        if (context.mode !== "multi") {
          args.playCountdownShownRef.current = false;
        }
        args.playCountdownSfxPlayedRef.current = false;
        args.setPlayResult(null);
        args.setRecommendCount(0);
        args.setRecommendSaving(false);
        args.setPlayRewardApplied(false);
        args.dispatchGameEvent({ type: "reset_votes" });
        args.multiResolvedQuizIndicesRef.current.clear();
        args.dispatchGameEvent({ type: "set_live_scores", scores: [] });
        args.patchPlaySession({ submittingAnswer: false, submittingSkip: false, submittingHint: false });
        if (context.mode === "solo") {
          args.startCountdown();
        }
        if (context.mode === "multi") {
          if (context.sendReady && context.roomId) {
            dispatchMultiCommand({
              type: "ready",
              room_id: context.roomId,
              user_uid: args.playUserUid,
            });
          }
          args.dispatchGameEvent({ type: "sync_message", message: "동기화 중..." });
        }
        args.setScreen("playing");
      } catch (error) {
        args.setPlayError(args.toErrorMessage(error));
      } finally {
        args.setPlayLoading(false);
      }
    },
    [args]
  );

  const startPlay = useCallback(
    (mode: PlayMode, quizbook: any, roomId?: string, isHost?: boolean, immediateStart = false, sendReady = false) => {
      args.stopPlayAudio();
      if (args.isDailyQuizbookId(quizbook.id) && args.dbProfile?.playedQuizbooks.includes(quizbook.id)) {
        return;
      }
      args.setPlayContext({ mode, quizbook, roomId, isHost });
      args.resetPlaySession();
      args.setRecommendCount(0);
      args.setRecommendSaving(false);
      args.setPlayError("");
      args.setMultiLeaderboard([]);
      args.dispatchGameEvent({ type: "reset_votes" });
      args.multiResolvedQuizIndicesRef.current.clear();
      args.playCountdownShownRef.current = false;
      args.playCountdownSfxPlayedRef.current = false;
      args.multiGameOverHandledRef.current = false;
      args.multiLastQuizIndexRef.current = -1;
      args.dispatchGameEvent({ type: "sync_message", message: mode === "multi" ? "다른 유저들을 기다리는 중입니다." : "" });
      args.patchPlaySession({ chatMessages: [] });
      args.dispatchGameEvent({ type: "waiting", message: mode === "multi" ? "다른 유저들을 기다리는 중입니다." : "", readyCount: 0, totalMembers: 0 });
      args.dispatchGameEvent({ type: "sync_message", message: mode === "multi" ? "다른 유저들을 기다리는 중입니다." : "", nextPending: false });
      args.dispatchGameEvent({ type: "set_live_scores", scores: [] });
      args.patchPlaySession({ submittingAnswer: false, submittingSkip: false, submittingHint: false });
      if (mode === "multi") {
        const context: LoadPlayContext = { mode, quizbook, roomId, isHost, sendReady };
        args.patchPlaySession({ quizzes: [], currentQuizIndex: 0 });
        args.setPlayInput("");
        args.patchPlaySession({ revealedAnswers: [], externalCorrect: false });
        args.patchPlaySession({ correctCount: 0, skippedCount: 0, timeoutCount: 0 });
        args.patchPlaySession({
          timeLeft: 0,
          countdownSeconds: 0,
          hintRevealed: false,
          canHint: true,
          canSkip: true,
          totalQuizzes: Math.max(0, Number(quizbook?.questionCount ?? 0)),
        });
        args.setPlayResult(null);
        args.setRecommendCount(0);
        args.setRecommendSaving(false);
        args.setPlayRewardApplied(false);
        args.setScreen("playing");
        void loadPlaySession(context);
        return;
      }
      if (immediateStart) {
        const context = { mode, quizbook, roomId, isHost };
        void loadPlaySession(context);
        return;
      }
      args.setScreen("quiz-intro");
    },
    [args, loadPlaySession]
  );

  const submitPlayAnswer = useCallback(() => {
    const input = args.playInput.trim();
    if (!input) return;

    if (args.playContext?.mode === "multi" && args.playContext.roomId) {
      if (args.multiSubmittingAnswer) return;
      if (args.multiNextPending || args.playPhase === "showAnswer" || !args.currentQuiz || args.playCountdownSeconds > 0) {
        dispatchMultiCommand({ type: "chatSend", chatSendMsg: input, highLight: false });
        args.setPlayInput("");
        return;
      }

      const quiz = args.currentQuiz;
      const answers = quiz.answer.map((item) => String(item));
      const normalizedInput = args.normalizeAnswer(input);
      const isCandidate = answers.some((item) => args.normalizeAnswer(item) === normalizedInput);
      if (!isCandidate) {
        dispatchMultiCommand({ type: "chatSend", chatSendMsg: input, highLight: false });
        args.setPlayInput("");
        return;
      }

      args.patchPlaySession({ submittingAnswer: true });
      void (async () => {
        try {
          const result = await withRetry(
            () =>
              checkAnswer({
                roomId: args.playContext?.roomId as string,
                userUid: args.playUserUid,
                inputAnswer: input,
              }),
            { retries: 1, delayMs: 250 }
          );
          const correct = result === "correct";
          dispatchMultiCommand({ type: "chatSend", chatSendMsg: input, highLight: correct });
          if (correct) {
            args.stopPlayAudio();
            args.setPlayInput("");
            args.dispatchGameEvent({ type: "sync_message", message: "정답 판정 완료. 다음 문제를 기다리는 중..." });
          } else {
            args.setPlayInput("");
            args.patchPlaySession({ submittingAnswer: false });
          }
        } catch (error) {
          args.patchPlaySession({ submittingAnswer: false });
        } finally {
        }
      })();
      return;
    }

    if (args.playContext?.mode === "solo" && (args.playCountdownSeconds > 0 || args.playPhase === "showAnswer" || !args.currentQuiz)) {
      args.dispatchGameEvent({ type: "chat", content: `${args.profileNickname} : ${input}`, highLight: false });
      args.setPlayInput("");
      return;
    }

    if (args.playCountdownSeconds > 0) return;
    if (!args.currentQuiz) return;
    const quiz = args.currentQuiz;
    const answers = quiz.answer.map((item) => String(item));

    if (args.playPhase === "showAnswer") return;
    const normalizedInput = args.normalizeAnswer(input);
    const correct = answers.some((item) => args.normalizeAnswer(item) === normalizedInput);
    args.dispatchGameEvent({ type: "chat", content: `${args.profileNickname} : ${input}`, highLight: correct });
    if (!correct) {
      args.setPlayInput("");
      return;
    }
    args.stopPlayAudio();
    args.setPlayInput("");
    args.dispatchGameEvent({ type: "show_answer", reason: "correct" });
    args.patchPlaySession({ revealedAnswers: answers, externalCorrect: false });
  }, [args]);

  const skipPlayQuiz = useCallback(() => {
    const quiz = args.currentQuiz;
    if (!quiz || args.playPhase === "showAnswer") return;
    if (args.playCountdownSeconds > 0) return;
    if (args.playContext?.mode === "multi" && !args.playCanSkip) return;

    if (args.playContext?.mode === "multi" && args.playContext.roomId) {
      if (args.multiNextPending) return;
      if (args.multiSubmittingSkip) return;
      args.patchPlaySession({ submittingSkip: true, canSkip: false });
      void (async () => {
        try {
          const result = await withRetry(
            () =>
              voteSkip({
                roomId: args.playContext?.roomId as string,
                userUid: args.playUserUid,
              }),
            { retries: 1, delayMs: 250 }
          );
          if (result.result === "ignored") {
            if (result.reason === "already_voted") {
              args.dispatchGameEvent({
                type: "skip_voted",
                current: args.playSessionState.skipCount,
                target: args.playSessionState.voteTarget,
                userVoted: true,
              });
            } else if (result.reason === "answer_revealed") {
              args.patchPlaySession({ canSkip: false });
            }
            return;
          }
          if (
            typeof result.current_count === "number" &&
            typeof result.target === "number" &&
            result.current_count < result.target
          ) {
            return;
          }
          args.dispatchGameEvent({ type: "sync_message", message: "스킵 조건 충족. 다음 문제를 동기화하는 중..." });
        } catch (error) {
          args.patchPlaySession({ canSkip: true });
        } finally {
          args.patchPlaySession({ submittingSkip: false });
        }
      })();
      return;
    }

    args.stopPlayAudio();
    args.dispatchGameEvent({ type: "show_answer", reason: "skip" });
    args.patchPlaySession({
      revealedAnswers: quiz.answer.map((item) => String(item)),
      externalCorrect: false,
    });
  }, [args]);

  const voteHintForPlay = useCallback(() => {
    if (args.playContext?.mode !== "multi" || !args.playContext.roomId) {
      return;
    }
    if (!args.playCanHint) return;
    if (args.multiNextPending) return;
    if (args.multiSubmittingHint) return;
    args.patchPlaySession({ submittingHint: true, canHint: false });
    void (async () => {
      try {
        const result = await withRetry(
          () =>
            voteHint({
              roomId: args.playContext?.roomId as string,
              userUid: args.playUserUid,
            }),
          { retries: 1, delayMs: 250 }
        );
        if (result.result === "ignored") {
          if (result.reason === "already_voted") {
            args.dispatchGameEvent({
              type: "hint_voted",
              current: args.playSessionState.hintCount,
              target: args.playSessionState.voteTarget,
              userVoted: true,
            });
          } else if (result.reason === "answer_revealed") {
            args.patchPlaySession({ canHint: false });
          }
          return;
        }
        if (
          typeof result.current_count === "number" &&
          typeof result.target === "number" &&
          result.current_count < result.target
        ) {
          return;
        }
      } catch (error) {
        args.patchPlaySession({ canHint: true });
      } finally {
        args.patchPlaySession({ submittingHint: false });
      }
    })();
  }, [args]);

  const requestSoloHintForPlay = useCallback(() => {
    if (args.playContext?.mode !== "solo") return;
    if (args.playCountdownSeconds > 0) return;
    if (args.playPhase === "showAnswer") return;
    if (args.playHintRevealed || !args.playCanHint) return;
    args.patchPlaySession({ hintRevealed: true, canHint: false });
  }, [args]);

  const nextPlayQuiz = useCallback(() => {
    args.stopPlayAudio();
    const isMulti = args.playContext?.mode === "multi";
    if (isMulti) {
      args.setPlayInput("");
      args.patchPlaySession({ revealedAnswers: [], externalCorrect: false });
      args.dispatchGameEvent({ type: "sync_message", message: "다음 문제를 동기화하는 중...", nextPending: true });
      dispatchMultiCommand({ type: "quiz_displayed" });
      return;
    }
    const currentQuizId = args.currentQuiz?.id ? String(args.currentQuiz.id) : "";
    const solvedCurrentQuiz =
      args.playEndReason === "correct" && currentQuizId && !args.playSolvedQuizIds.includes(currentQuizId);
    const nextSolvedIds =
      solvedCurrentQuiz
        ? args.mergeUniqueStrings(args.playSolvedQuizIds, [currentQuizId])
        : args.playSolvedQuizIds;
    const nextCorrectCount = args.playCorrectCount + (args.playEndReason === "correct" ? 1 : 0);
    const nextSkippedCount = args.playSkippedCount + (args.playEndReason === "skip" ? 1 : 0);
    const nextTimeoutCount = args.playTimeoutCount + (args.playEndReason === "timeout" ? 1 : 0);
    const next = args.currentQuizIndex + 1;
    if (next >= args.currentQuizzes.length) {
      const encounteredQuizIds = args.currentQuizzes
        .map((item) => (item.id ? String(item.id) : ""))
        .filter((item) => item.length > 0);
      const mode = args.playContext?.mode ?? "solo";
      const isDaily = mode === "solo" && args.isDailyQuizbookId(args.playContext?.quizbook.id ?? "");
      const isFirstDailyPlay = isDaily && !Boolean(args.dbProfile?.playedQuizbooks.includes(args.playContext?.quizbook.id ?? ""));
      const coinPerCorrect = 5;
      const dailyBonusCoins = isFirstDailyPlay ? nextCorrectCount * 10 : 0;
      args.setPlayResult({
        quizbookId: args.playContext?.quizbook.id ?? "",
        mode,
        total: args.currentQuizzes.length,
        correct: nextCorrectCount,
        quizbookTitle: args.playContext?.quizbook.title ?? "퀴즈",
        earnedCoins: nextCorrectCount * coinPerCorrect,
        dailyBonusCoins,
        encounteredQuizIds,
        solvedQuizIds: nextSolvedIds,
        skipped: nextSkippedCount,
        timeout: nextTimeoutCount,
        categoryStats: args.buildResultStatRows(args.currentQuizzes, nextSolvedIds, (quiz) => String(quiz.category ?? "unknown")),
        difficultyStats: args.buildResultStatRows(args.currentQuizzes, nextSolvedIds, (quiz) => String(quiz.difficulty ?? "unknown")),
      });
      args.patchPlaySession({
        solvedQuizIds: nextSolvedIds,
        correctCount: nextCorrectCount,
        skippedCount: nextSkippedCount,
        timeoutCount: nextTimeoutCount,
      });
      const isInfiniteMulti = mode === "multi" && args.playContext?.quizbook.id === "all_random_official";
      const shouldShowRecommend = mode === "multi" && !isInfiniteMulti;
      if (mode === "multi") {
        args.dispatchGameEvent({ type: "sync_message", message: "", nextPending: false });
      }
      args.setScreen(shouldShowRecommend ? "recommend" : "result");
      return;
    }
    args.patchPlaySession({
      solvedQuizIds: nextSolvedIds,
      correctCount: nextCorrectCount,
      skippedCount: nextSkippedCount,
      timeoutCount: nextTimeoutCount,
    });
    args.moveToNextQuiz(next, Number(args.currentQuizzes[next]?.playTime ?? 60));
    args.setPlayInput("");
    args.patchPlaySession({ revealedAnswers: [], externalCorrect: false });
    if (args.playContext?.mode === "multi") {
      args.dispatchGameEvent({ type: "sync_message", message: "", nextPending: false });
    }
  }, [args]);

  return {
    startPlay,
    loadPlaySession,
    submitPlayAnswer,
    skipPlayQuiz,
    voteHintForPlay,
    requestSoloHintForPlay,
    nextPlayQuiz,
  };
}


















