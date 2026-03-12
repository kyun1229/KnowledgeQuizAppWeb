import { useCallback } from "react";
import { parseQuiz, type Quiz } from "../../lib/models/quiz";
import { dispatchMultiCommand } from "../../lib/game/multiPlayerAdapter";
import type { SessionGameEvent } from "../../lib/game/usePlaySessionMachine";
import type { PlayResult } from "../components/PlayScreens";

type MultiRealtimeEvent = { type: string; payload?: Record<string, unknown> };

type PlayContextLike = {
  mode: "solo" | "multi";
  quizbook: { id: string; title: string };
  isHost?: boolean;
} | null;

function toFiniteNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function getAuthoritativeRemainingTime(payload: Record<string, unknown>, fallback: number): number {
  const fromTimeLeft = toFiniteNumber(payload.time_left);
  const payloadQuiz =
    payload.quiz && typeof payload.quiz === "object"
      ? (payload.quiz as Record<string, unknown>)
      : null;
  const playTime = toFiniteNumber(payload.play_time) ?? toFiniteNumber(payloadQuiz?.play_time);
  if (fromTimeLeft != null) {
    if (fromTimeLeft > 0) return Math.max(0, Math.floor(fromTimeLeft));
    if (playTime != null && playTime > 0) return Math.floor(playTime);
  }

  const startedAt = toFiniteNumber(payload.timer_started_at);
  if (playTime != null && startedAt != null && startedAt > 0) {
    const elapsed = Date.now() / 1000 - startedAt;
    return Math.max(0, Math.ceil(playTime - elapsed));
  }

  return Math.max(0, Math.floor(fallback));
}

type Args = {
  playContext: PlayContextLike;
  playSessionState: { hintCount: number; skipCount: number; voteTarget: number; phase: string; endReason?: string; syncMessage?: string; submittingAnswer?: boolean };
  playCorrectCount: number;
  currentQuizIndex: number;
  playTimeLeft: number;
  currentQuizzes: Quiz[];
  playSkippedCount: number;
  playSolvedQuizIds: string[];
  playTimeoutCount: number;
  playUserUid: string;
  screen: "auth" | "start" | "app" | "introduce" | "quiz-intro" | "playing" | "recommend" | "result";
  dispatchGameEvent: (event: SessionGameEvent) => void;
  patchPlaySession: (patch: Record<string, unknown>) => void;
  setPlayInput: (value: string) => void;
  setScreen: React.Dispatch<React.SetStateAction<"auth" | "start" | "app" | "introduce" | "quiz-intro" | "playing" | "recommend" | "result">>;
  setPlayResult: React.Dispatch<React.SetStateAction<PlayResult | null>>;
  setPlayContext: React.Dispatch<React.SetStateAction<any>>;
  setTab: React.Dispatch<React.SetStateAction<"main" | "solo" | "multi" | "quizbook" | "profile">>;
  resetPlaySession: () => void;
  settleMultiQuizResult: (quizIndex: number, result: "correct" | "skip" | "timeout") => void;
  buildResultStatRows: (
    quizzes: Quiz[],
    solvedIds: string[],
    keySelector: (quiz: Quiz) => string
  ) => Array<{ key: string; solved: number; total: number }>;
  multiGameOverHandledRef: React.MutableRefObject<boolean>;
  multiLastQuizIndexRef: React.MutableRefObject<number>;
  playCountdownShownRef: React.MutableRefObject<boolean>;
  onConnectionLost?: () => void;
  stopPlayAudio: () => void;
  refreshMultiVoteProgress?: () => void | Promise<void>;
};

export function useMultiRealtimeEventHandler({
  playContext,
  playSessionState,
  playCorrectCount,
  currentQuizIndex,
  playTimeLeft,
  currentQuizzes,
  playSkippedCount,
  playSolvedQuizIds,
  playTimeoutCount,
  playUserUid,
  screen,
  dispatchGameEvent,
  patchPlaySession,
  setPlayInput,
  setScreen,
  setPlayResult,
  setPlayContext,
  setTab,
  resetPlaySession,
  settleMultiQuizResult,
  buildResultStatRows,
  multiGameOverHandledRef,
  multiLastQuizIndexRef,
  playCountdownShownRef,
  onConnectionLost,
  stopPlayAudio,
  refreshMultiVoteProgress,
}: Args) {
  return useCallback(
    (event: MultiRealtimeEvent) => {
      if (playContext?.mode !== "multi") return;
      const payload = event.payload ?? {};

      if (event.type === "all_connected") {
        if (!playCountdownShownRef.current) {
          playCountdownShownRef.current = true;
        }
        dispatchGameEvent({ type: "all_connected" });
        dispatchGameEvent({ type: "sync_message", message: "모든 참가자 준비 완료. 문제 출제를 기다리는 중..." });
        return;
      }

      if (event.type === "ws_opened") {
        patchPlaySession({
          errorMessage: "",
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
        });
        const reconnected = Boolean(payload.reconnected);
        if (reconnected && (screen === "playing" || screen === "result")) {
          dispatchGameEvent({ type: "sync_message", message: "연결이 복구되었습니다. 현재 상태를 다시 동기화합니다...", nextPending: true });
          dispatchMultiCommand({ type: "request_state_sync" });
        }
        return;
      }

      if (event.type === "ws_reconnecting") {
        onConnectionLost?.();
        patchPlaySession({
          canSkip: false,
          canHint: false,
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
        });
        dispatchGameEvent({ type: "sync_message", message: "연결 재시도 중입니다... 현재 상태를 유지합니다.", nextPending: true });
        return;
      }

      if (event.type === "ws_closed") {
        onConnectionLost?.();
        patchPlaySession({
          canSkip: false,
          canHint: false,
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
        });
        dispatchGameEvent({ type: "sync_message", message: "서버 연결이 끊겼습니다. 재연결 중입니다.", nextPending: true });
        return;
      }

      if (event.type === "waiting") {
        const readyCount = Math.max(0, Number(payload.ready_count ?? 0));
        const totalMembers = Math.max(0, Number(payload.total_members ?? payload.total_count ?? 0));
        const message = String(payload.message ?? "다른 유저들을 기다리는 중입니다.");
        dispatchGameEvent({ type: "waiting", message, readyCount, totalMembers });
        return;
      }

      if (event.type === "quiz_out") {
        const currentIndex = Math.max(0, Number(payload.current_index ?? 0));
        const totalQuizzes = Math.max(0, Number(payload.total_quizzes ?? 0));
        if (currentIndex < multiLastQuizIndexRef.current) {
          return;
        }
        const quizPayload = payload.quiz;
        const parsedQuiz = quizPayload && typeof quizPayload === "object" ? parseQuiz(quizPayload as Record<string, unknown>) : undefined;
        const playTime = Math.max(1, Number(parsedQuiz?.playTime ?? payload.play_time ?? 60));
        setPlayInput("");
        patchPlaySession({ revealedAnswers: [], externalCorrect: false });
        dispatchGameEvent({
          type: "quiz_out",
          index: currentIndex,
          timeLeft: playTime,
          quiz: parsedQuiz,
          totalQuizzes,
        });
        patchPlaySession({
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
          ...(totalQuizzes > 0 ? { totalQuizzes } : {}),
        });
        dispatchGameEvent({ type: "sync_message", message: "", nextPending: false });
        multiLastQuizIndexRef.current = currentIndex;
        setScreen("playing");
        return;
      }

      if (event.type === "quiz_started") {
        const currentIndex = Math.max(0, Number(payload.current_index ?? currentQuizIndex));
        const authoritativeTimeLeft = getAuthoritativeRemainingTime(
          payload,
          Math.max(1, Number(currentQuizzes[currentIndex]?.playTime ?? playTimeLeft ?? 60))
        );
        dispatchGameEvent({
          type: "quiz_started",
          index: currentIndex,
          timeLeft: authoritativeTimeLeft,
        });
        dispatchGameEvent({ type: "sync_message", message: "", nextPending: false });
        patchPlaySession({
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
        });
        return;
      }

      if (event.type === "chatReceive") {
        const content = String(payload.chatReceiveMsg ?? "").trim();
        if (content) dispatchGameEvent({ type: "chat", content, highLight: Boolean(payload.highLight) });
        return;
      }

      if (event.type === "state_sync") {
        const currentIndex = Math.max(0, Number(payload.current_index ?? 0));
        const totalQuizzes = Math.max(0, Number(payload.total_quizzes ?? 0));
        const voteTarget = Math.max(0, Number(payload.vote_target ?? 0));
        const skipCount = Math.max(0, Number(payload.skip_count ?? 0));
        const hintCount = Math.max(0, Number(payload.hint_count ?? 0));
        const quizPayload = payload.quiz;
        const parsedQuiz = quizPayload && typeof quizPayload === "object" ? parseQuiz(quizPayload as Record<string, unknown>) : undefined;
        const currentQuiz = currentQuizzes[currentQuizIndex];
        const authoritativeTimeLeft = getAuthoritativeRemainingTime(
          payload,
          Math.max(1, Number(parsedQuiz?.playTime ?? currentQuiz?.playTime ?? playTimeLeft ?? 60))
        );
        const hasAdvancedQuiz =
          currentIndex > currentQuizIndex ||
          (Boolean(parsedQuiz?.id) && parsedQuiz?.id !== currentQuiz?.id);
        if (hasAdvancedQuiz && playSessionState.phase === "showAnswer") {
          setPlayInput("");
          patchPlaySession({ revealedAnswers: [], externalCorrect: false });
        }
        dispatchGameEvent({
          type: "state_sync",
          index: currentIndex,
          timeLeft: authoritativeTimeLeft,
          quiz: parsedQuiz,
          totalQuizzes,
          phase: String(payload.phase ?? "playing") as "loading" | "countdown" | "intro" | "playing" | "showAnswer" | "finished",
          skipCount,
          hintCount,
          voteTarget,
          hintRevealed: Boolean(payload.hint_revealed),
          userSkipVoted: Boolean(payload.user_skip_voted),
          userHintVoted: Boolean(payload.user_hint_voted),
        });
        patchPlaySession({
          errorMessage: "",
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
          ...(totalQuizzes > 0 ? { totalQuizzes } : {}),
        });
        const scoresRaw = payload.scores;
        if (scoresRaw && typeof scoresRaw === "object") {
          const entries = Object.entries(scoresRaw as Record<string, unknown>)
            .map(([name, score]) => ({ name: String(name), score: Number(score ?? 0) }))
            .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
          dispatchGameEvent({ type: "set_live_scores", scores: entries });
        }
        dispatchGameEvent({ type: "sync_message", message: "", nextPending: false });
        if (screen !== "playing") setScreen("playing");
        multiLastQuizIndexRef.current = currentIndex;
        return;
      }

      if (event.type === "skip") {
        stopPlayAudio();
        const quiz = currentQuizzes[currentQuizIndex] ?? null;
        const isTimeout = String(payload.reason ?? "") === "timeout";
        if (!quiz) {
          patchPlaySession({ revealedAnswers: [], externalCorrect: false });
          return;
        }
        settleMultiQuizResult(currentQuizIndex, isTimeout ? "timeout" : "skip");
        dispatchGameEvent({ type: "sync_message", message: String(playSessionState.syncMessage ?? ""), nextPending: false });
        patchPlaySession({ submittingSkip: false, submittingHint: false });
        dispatchGameEvent({ type: "reset_votes" });
        dispatchGameEvent({ type: "lock_actions" });
        dispatchGameEvent({ type: "show_answer", reason: isTimeout ? "timeout" : "skip" });
        patchPlaySession({ revealedAnswers: quiz.answer.map((item) => String(item)), externalCorrect: false });
        return;
      }

      if (event.type === "answer_correct") {
        stopPlayAudio();
        const quiz = currentQuizzes[currentQuizIndex] ?? null;
        if (!quiz) return;
        dispatchGameEvent({ type: "sync_message", message: String(playSessionState.syncMessage ?? ""), nextPending: false });
        patchPlaySession({ submittingAnswer: false, submittingSkip: false, submittingHint: false });
        dispatchGameEvent({ type: "reset_votes" });
        dispatchGameEvent({ type: "lock_actions" });
        const answerUserUid = String(payload.answer_user_uid ?? payload.user_uid ?? "");
        const selfCorrect = answerUserUid.length > 0
          ? answerUserUid === playUserUid
          : Boolean(playSessionState.submittingAnswer);
        if ((playSessionState.phase === "showAnswer" && playSessionState.endReason === "correct") || selfCorrect) {
          if (!(playSessionState.phase === "showAnswer" && playSessionState.endReason === "correct")) {
            dispatchGameEvent({ type: "show_answer", reason: "correct" });
            patchPlaySession({ revealedAnswers: quiz.answer.map((item) => String(item)), externalCorrect: false });
          }
          settleMultiQuizResult(currentQuizIndex, "correct");
        }
        if (!(playSessionState.phase === "showAnswer" && playSessionState.endReason === "correct") && !selfCorrect) {
          dispatchGameEvent({ type: "show_answer", reason: "correct" });
          patchPlaySession({ revealedAnswers: quiz.answer.map((item) => String(item)), externalCorrect: true });
        }
        dispatchGameEvent({ type: "sync_message", message: "정답 처리 완료. 다음 문제를 준비하는 중..." });
        return;
      }

      if (event.type === "hint") {
        dispatchGameEvent({ type: "hint" });
        return;
      }

      if (event.type === "skip_voted") {
        const current = Math.max(0, Number(payload.current_skip_count ?? playSessionState.skipCount));
        const target = Math.max(0, Number(payload.current_target_skip_count ?? playSessionState.voteTarget));
        const votedUserUid = String(payload.user_uid ?? "");
        const userVoted = votedUserUid.length > 0 ? votedUserUid === playUserUid : false;
        dispatchGameEvent({ type: "skip_voted", current, target, userVoted });
        return;
      }

      if (event.type === "hint_voted") {
        const current = Math.max(0, Number(payload.current_hint_count ?? playSessionState.hintCount));
        const target = Math.max(0, Number(payload.current_target_hint_count ?? playSessionState.voteTarget));
        const votedUserUid = String(payload.user_uid ?? "");
        const userVoted = votedUserUid.length > 0 ? votedUserUid === playUserUid : false;
        dispatchGameEvent({ type: "hint_voted", current, target, userVoted });
        return;
      }

      if (event.type === "host_changed") {
        const newHostUid = String(payload.new_host_uid ?? "");
        const isHost = newHostUid.length > 0 && newHostUid === playUserUid;
        setPlayContext((prev: any) => {
          if (!prev || prev.mode !== "multi") return prev;
          return { ...prev, isHost };
        });
        void refreshMultiVoteProgress?.();
        return;
      }

      if (event.type === "unjoined") {
        stopPlayAudio();
        setPlayContext(null);
        resetPlaySession();
        setScreen("app");
        setTab("multi");
        return;
      }

      if (event.type === "user_disconnected") {
        const userName = String(payload.user_name ?? "알 수 없음");
        void refreshMultiVoteProgress?.();
        return;
      }

      if (event.type === "user_joined") {
        void refreshMultiVoteProgress?.();
        return;
      }

      if (event.type === "connection_failed" || event.type === "error") {
        const message = String(payload.message ?? "멀티 처리 중 오류가 발생했습니다.");
        patchPlaySession({
          errorMessage: message,
          canSkip: true,
          canHint: true,
          submittingAnswer: false,
          submittingSkip: false,
          submittingHint: false,
        });
        return;
      }

      if (event.type === "game_over" && screen === "playing") {
        stopPlayAudio();
        if (multiGameOverHandledRef.current) return;
        multiGameOverHandledRef.current = true;
        let finalCorrectCount = playCorrectCount;
        const finalSolvedQuizIds = playSolvedQuizIds;
        let finalSkippedCount = playSkippedCount;
        let finalTimeoutCount = playTimeoutCount;

        const currentQuiz = currentQuizzes[currentQuizIndex] ?? null;
        if (playSessionState.phase !== "showAnswer" && currentQuiz) {
          const isTimeout = playTimeLeft <= 1;
          dispatchGameEvent({ type: "show_answer", reason: isTimeout ? "timeout" : "skip" });
          patchPlaySession({ revealedAnswers: currentQuiz.answer.map((item) => String(item)), externalCorrect: false });
          if (isTimeout) {
            finalTimeoutCount += 1;
          } else {
            finalSkippedCount += 1;
          }
          patchPlaySession({ skippedCount: finalSkippedCount, timeoutCount: finalTimeoutCount });
        }

        const encounteredQuizIds = currentQuizzes
          .slice(0, Math.max(currentQuizIndex + 1, 1))
          .map((item) => (item.id ? String(item.id) : ""))
          .filter((item) => item.length > 0);
        const gameOverMessage = String(payload.message ?? "게임이 종료되었습니다.");
        setPlayResult({
          quizbookId: playContext.quizbook.id,
          mode: "multi",
          total: Math.max(currentQuizIndex + 1, 1),
          correct: finalCorrectCount,
          quizbookTitle: playContext.quizbook.title,
          earnedCoins: finalCorrectCount * 3,
          dailyBonusCoins: 0,
          encounteredQuizIds,
          solvedQuizIds: finalSolvedQuizIds,
          skipped: finalSkippedCount,
          timeout: finalTimeoutCount,
          categoryStats: buildResultStatRows(currentQuizzes, finalSolvedQuizIds, (quiz) => String(quiz.category ?? "미분류")),
          difficultyStats: buildResultStatRows(currentQuizzes, finalSolvedQuizIds, (quiz) => String(quiz.difficulty ?? "미분류")),
        });
        dispatchGameEvent({ type: "sync_message", message: gameOverMessage, nextPending: false });
        const isInfiniteMode = playContext.quizbook.id === "all_random_official";
        setScreen(isInfiniteMode ? "result" : "recommend");
      }
    },
    [
          buildResultStatRows,
      currentQuizIndex,
      currentQuizzes,
      dispatchGameEvent,
      multiGameOverHandledRef,
      multiLastQuizIndexRef,
      patchPlaySession,
      playContext,
      playCorrectCount,
      playCountdownShownRef,
      playSessionState.hintCount,
      playSessionState.endReason,
      playSessionState.phase,
      playSessionState.skipCount,
      playSessionState.voteTarget,
      playSkippedCount,
      playSolvedQuizIds,
      playTimeLeft,
      playTimeoutCount,
      playUserUid,
      resetPlaySession,
      screen,
      setPlayContext,
      setPlayInput,
      setPlayResult,
      setScreen,
      setTab,
      refreshMultiVoteProgress,
      settleMultiQuizResult,
    ]
  );
}





