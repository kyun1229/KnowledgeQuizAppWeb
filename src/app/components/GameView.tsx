import type { FormEvent } from "react";
import type { GamePhase, QuizPayload } from "../types";

interface GameViewProps {
  gamePhase: GamePhase;
  currentIndex: number;
  totalQuizzes: number;
  remainingTime: number;
  skipCount: number;
  hintCount: number;
  voteTarget: number;
  currentQuiz: QuizPayload | null;
  hintRevealed: boolean;
  answerInput: string;
  gameMessage: string;
  isCheckingAnswer: boolean;
  isSkipSubmitting: boolean;
  isHintSubmitting: boolean;
  userSkipVoted: boolean;
  userHintVoted: boolean;
  onAnswerInputChange: (value: string) => void;
  onSubmitAnswer: (event: FormEvent) => void;
  onRequestSkip: () => void;
  onRequestHint: () => void;
  onReconnect: () => void;
}

export function GameView(props: GameViewProps) {
  const {
    gamePhase,
    currentIndex,
    totalQuizzes,
    remainingTime,
    skipCount,
    hintCount,
    voteTarget,
    currentQuiz,
    hintRevealed,
    answerInput,
    gameMessage,
    isCheckingAnswer,
    isSkipSubmitting,
    isHintSubmitting,
    userSkipVoted,
    userHintVoted,
    onAnswerInputChange,
    onSubmitAnswer,
    onRequestSkip,
    onRequestHint,
    onReconnect,
  } = props;

  return (
    <>
      <h2>{gamePhase === "ended" ? "결과" : "게임 플레이"}</h2>
      <div className="metrics-grid">
        <article className="metric-card">
          <span>진행도</span>
          <strong>
            {currentIndex + 1}/{totalQuizzes}
          </strong>
        </article>
        <article className="metric-card">
          <span>남은 시간</span>
          <strong>{remainingTime}s</strong>
        </article>
        <article className="metric-card">
          <span>스킵 투표</span>
          <strong>
            {skipCount}/{voteTarget}
          </strong>
        </article>
        <article className="metric-card">
          <span>힌트 투표</span>
          <strong>
            {hintCount}/{voteTarget}
          </strong>
        </article>
      </div>

      {currentQuiz && (
        <div className="quiz-box">
          <div className="quiz-tags">
            <span className="quiz-tag">{currentQuiz.category ?? "-"}</span>
            <span className="quiz-tag">{currentQuiz.difficulty ?? "-"}</span>
            <span className="quiz-tag">{currentQuiz.detail_category ?? "-"}</span>
          </div>
          {hintRevealed && (
            <p className="hint-box">
              힌트: <strong>{currentQuiz.hint ?? "-"}</strong>
            </p>
          )}
        </div>
      )}

      {gamePhase === "playing" && (
        <form className="answer-form" onSubmit={onSubmitAnswer}>
          <input
            value={answerInput}
            onChange={(event) => onAnswerInputChange(event.target.value)}
            placeholder="정답 입력"
            className="answer-input"
            aria-label="정답 입력"
          />
          <div className="button-row">
            <button type="submit" disabled={isCheckingAnswer} className="btn-blue" aria-busy={isCheckingAnswer}>
              {isCheckingAnswer ? "확인 중..." : "정답 제출"}
            </button>
            <button
              type="button"
              onClick={onRequestSkip}
              disabled={isSkipSubmitting || userSkipVoted}
              className="vote-btn vote-skip"
              aria-busy={isSkipSubmitting}
            >
              {userSkipVoted ? "스킵 투표 완료" : isSkipSubmitting ? "요청 중..." : "스킵 투표"}
            </button>
            <button
              type="button"
              onClick={onRequestHint}
              disabled={isHintSubmitting || userHintVoted}
              className="vote-btn vote-hint"
              aria-busy={isHintSubmitting}
            >
              {userHintVoted ? "힌트 투표 완료" : isHintSubmitting ? "요청 중..." : "힌트 투표"}
            </button>
            <button type="button" onClick={onReconnect}>
              WS 재연결
            </button>
          </div>
        </form>
      )}

      {gameMessage && (
        <p className="game-message" role="status" aria-live="polite">
          {gameMessage}
        </p>
      )}
    </>
  );
}
