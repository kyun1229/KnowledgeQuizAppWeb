import type { Quiz as DbQuiz } from "../../lib/models/quiz";
import type { GamePhase } from "../../lib/game/gameSessionProvider";


import { useCallback, useEffect, useRef, useState } from "react";
import { ChatMessages } from "./ChatMessages";
import { toKoreanCategoryLabel } from "../../lib/constants/categoryLabels";
import { audioManager } from "../../lib/function/audioManager";
import { AudioSettingsPanel } from "./AudioSettingsPanel";
import { VideoPreloader } from "../../lib/function/videoPreloader";

export type PlayContextView = {
  quizbook: {
    title: string;
    isHost?: boolean;
  };
} | null;

export type PlayResult = {
  quizbookId: string;
  mode: "solo" | "multi";
  total: number;
  correct: number;
  quizbookTitle: string;
  earnedCoins: number;
  dailyBonusCoins: number;
  encounteredQuizIds: string[];
  solvedQuizIds: string[];
  skipped: number;
  timeout: number;
  categoryStats: Array<{ key: string; solved: number; total: number }>;
  difficultyStats: Array<{ key: string; solved: number; total: number }>;
};

const VIDEO_INTRO_BY_DIFFICULTY: Record<string, string> = {
  master: "/videos/master_level_intro.mp4",
  legend: "/videos/legend_level_intro.mp4",
  mythic: "/videos/mythic_level_intro.mp4",
  omega: "/videos/omega_level_intro.mp4",
};

function normalizeDifficulty(value?: string): string {
  const raw = String(value ?? "normal").trim().toLowerCase();
  const plain = raw.includes(".") ? raw.split(".").pop() ?? raw : raw;
  if (plain === "hard") return "expert";
  if (plain === "전설") return "legend";
  if (plain === "신화") return "mythic";
  if (plain === "오메가") return "omega";
  return plain;
}

function DifficultyIntro({
  difficulty,
  onFinished,
  inline = false,
}: {
  difficulty?: string;
  onFinished: () => void;
  inline?: boolean;
}) {
  const doneRef = useRef(false);
  const videoHostRef = useRef<HTMLDivElement | null>(null);
  const onFinishedRef = useRef(onFinished);
  const level = normalizeDifficulty(difficulty);
  const videoSrc = VIDEO_INTRO_BY_DIFFICULTY[level];
  const isExpert = level === "expert";
  const isNormal = level === "normal";
  const [preloadedVideo, setPreloadedVideo] = useState<HTMLVideoElement | null>(null);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const finishOnce = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onFinishedRef.current();
  }, []);

  useEffect(() => {
    doneRef.current = false;
  }, [level]);

  useEffect(() => {
    if (!videoSrc) {
      setPreloadedVideo(null);
      return;
    }
    const cachedVideo = VideoPreloader.instance.takeVideo(level);
    if (cachedVideo) {
      cachedVideo.pause();
      cachedVideo.currentTime = 0;
    }
    setPreloadedVideo(cachedVideo);
  }, [level, videoSrc]);

  useEffect(() => {
    if (!isNormal) return;
    const id = window.setTimeout(() => finishOnce(), 0);
    return () => window.clearTimeout(id);
  }, [isNormal]);

  useEffect(() => {
    if (!isExpert) return;
    const audio = VideoPreloader.instance.takeAudio(level) ?? new Audio("/videos/expert_level_intro.mp3");
    audio.volume = audioManager.getEffectiveVideoVolume();
    const complete = () => finishOnce();
    audio.onended = complete;
    audio.onerror = complete;
    audio.currentTime = 0;
    void audio.play().catch(complete);
    return () => {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.src = "";
    };
  }, [isExpert, level]);

  useEffect(() => {
    if (!videoSrc || !preloadedVideo || !videoHostRef.current) return;

    const host = videoHostRef.current;
    const video = preloadedVideo;
    const volume = audioManager.getEffectiveVideoVolume();
    const complete = () => finishOnce();

    video.className = "game-intro-video";
    video.autoplay = true;
    video.playsInline = true;
    video.preload = "auto";
    video.controls = false;
    video.muted = volume <= 0;
    video.volume = volume;
    video.onended = complete;
    video.onerror = complete;
    video.style.background = "#000";
    video.style.width = "100%";
    video.style.height = "100%";
    video.style.objectFit = "contain";
    if (inline) {
      video.style.borderRadius = "12px";
    } else {
      video.style.borderRadius = "0";
    }

    host.replaceChildren(video);
    video.currentTime = 0;
    void video.play().catch(() => undefined);

    return () => {
      video.onended = null;
      video.onerror = null;
      video.pause();
      if (host.contains(video)) {
        host.removeChild(video);
      }
    };
  }, [finishOnce, inline, preloadedVideo, videoSrc]);

  if (isNormal) {
    return inline ? <div className="game-intro-inline" /> : <section className="game-screen game-screen-dark game-countdown-screen" />;
  }

  if (isExpert) {
    if (inline) {
      return (
        <div className="game-intro-inline" style={{ gap: "14px" }}>
          <div style={{ fontSize: "52px", color: "rgba(255,255,255,0.7)" }} aria-hidden>
            ♪
          </div>
          <p className="game-countdown-label">Expert</p>
        </div>
      );
    }
    return (
      <section className="game-screen game-screen-dark game-countdown-screen" style={{ gap: "14px" }}>
        <div style={{ fontSize: "52px", color: "rgba(255,255,255,0.7)" }} aria-hidden>
          ♪
        </div>
        <p className="game-countdown-label">Expert</p>
      </section>
    );
  }

  if (videoSrc) {
    if (inline) {
      return (
        <div className="game-intro-inline" style={{ padding: 0 }}>
          {preloadedVideo ? (
            <div ref={videoHostRef} className="game-intro-video" style={{ background: "#000", borderRadius: "12px" }} />
          ) : (
            <video
              key={videoSrc}
              className="game-intro-video"
              src={videoSrc}
              autoPlay
              muted={audioManager.getEffectiveVideoVolume() <= 0}
              playsInline
              preload="auto"
              onLoadedMetadata={(event) => {
                event.currentTarget.volume = audioManager.getEffectiveVideoVolume();
              }}
              onEnded={finishOnce}
              onError={finishOnce}
              onLoadedData={(event) => {
                event.currentTarget.volume = audioManager.getEffectiveVideoVolume();
                void event.currentTarget.play().catch(() => undefined);
              }}
              style={{ background: "#000", borderRadius: "12px" }}
            />
          )}
        </div>
      );
    }
    return (
      <section className="game-screen game-screen-dark game-countdown-screen" style={{ padding: 0 }}>
        {preloadedVideo ? (
          <div ref={videoHostRef} style={{ width: "100%", height: "100%", background: "#000" }} />
        ) : (
          <video
            key={videoSrc}
            src={videoSrc}
            autoPlay
            muted={audioManager.getEffectiveVideoVolume() <= 0}
            playsInline
            preload="auto"
            onLoadedMetadata={(event) => {
              event.currentTarget.volume = audioManager.getEffectiveVideoVolume();
            }}
            onEnded={finishOnce}
            onError={finishOnce}
            onLoadedData={(event) => {
              event.currentTarget.volume = audioManager.getEffectiveVideoVolume();
              void event.currentTarget.play().catch(() => undefined);
            }}
            style={{ width: "100%", height: "100%", objectFit: "contain", background: "#000" }}
          />
        )}
      </section>
    );
  }

  if (inline) {
    return (
      <div className="game-intro-inline">
        <p className="game-countdown-label">문제 준비</p>
        <button className="secondary-button" onClick={finishOnce}>계속</button>
      </div>
    );
  }

  return (
    <section className="game-screen game-screen-dark game-countdown-screen">
      <p className="game-countdown-label">문제 준비</p>
      <button className="secondary-button" onClick={finishOnce}>계속</button>
    </section>
  );
}

export function QuizbookRecommendStage({
  quizbookTitle,
  recommendCount,
  maxRecommendCount,
  loading,
  onRecommend,
  onComplete,
}: {
  quizbookTitle: string;
  recommendCount: number;
  maxRecommendCount?: number;
  loading?: boolean;
  onRecommend: () => void;
  onComplete: () => void;
}) {
  const max = Math.max(1, maxRecommendCount ?? 5);
  const clamped = Math.max(0, Math.min(max, recommendCount));

  return (
    <section className="hero-shell">
      <div className="hero-card">
        <h2>퀴즈북이 어땠나요?</h2>
        <p>{quizbookTitle}</p>
        <p>추천 버튼으로 평가를 남겨주세요. ({clamped}/{max})</p>
        <div className="inline-action">
          <button className="primary-button" onClick={onRecommend} disabled={loading || clamped >= max}>
            추천하기
          </button>
          <button className="secondary-button" onClick={onComplete} disabled={loading}>
            결과 보기
          </button>
        </div>
      </div>
    </section>
  );
}

export function QuizIntroScreen({
  context,
  loading,
  error,
  syncMessage,
  onStart,
  onCancel,
}: {
  context: PlayContextView;
  loading: boolean;
  error: string;
  syncMessage?: string;
  onStart: () => void;
  onCancel: () => void;
}) {
  return (
    <section className="hero-shell">
      <div className="hero-card">
        <h2>퀴즈 시작</h2>
        <video
          src="/videos/particle.mp4"
          autoPlay
          muted
          loop
          playsInline
          style={{ width: "100%", maxHeight: "180px", objectFit: "cover", borderRadius: "12px", border: "1px solid #dfe6e9" }}
        />
        <p>{context ? context.quizbook.title : "선택된 퀴즈북이 없습니다."}</p>
        {syncMessage && <p>{syncMessage}</p>}
        {error && <p className="message-box">{error}</p>}
        <div className="inline-action">
          <button className="secondary-button" onClick={onCancel}>
            취소
          </button>
          <button className="primary-button" disabled={!context || loading} onClick={onStart}>
            {loading ? "불러오는 중..." : "시작하기"}
          </button>
        </div>
      </div>
    </section>
  );
}

export function PlayingScreen({
  phase,
  context,
  quiz,
  index,
  total,
  remainingTime,
  countdown,
  voteInfo,
  syncInfo,
  liveScores,
  currentUserName,
  hintVisible,
  revealedAnswers,
  externalCorrect,
  input,
  chatMessages,
  onInputChange,
  onSubmit,
  submitDisabled,
  onSkip,
  onHintVote,
  canSkipVote,
  skipActionLabel,
  canHintVote,
  hintActionLabel,
  onNext,
  showNextButton = true,
  nextDisabled,
  nextLabel,
  onExit,
  onIntroFinished,
  soloStats,
  allowChatDuringFeedback = false,
}: {
  phase?: GamePhase;
  context: PlayContextView;
  quiz: DbQuiz | null;
  index: number;
  total: number;
  remainingTime: number;
  countdown?: number;
  voteInfo?: { skipCount: number; hintCount: number; voteTarget: number; skipProgress?: string; hintProgress?: string };
  syncInfo?: { message: string; readyCount: number; totalMembers: number };
  liveScores?: Array<{ name: string; score: number }>;
  currentUserName?: string;
  hintVisible?: boolean;
  revealedAnswers?: string[];
  externalCorrect?: boolean;
  input: string;
  chatMessages?: Array<{ content: string; highLight?: boolean }>;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  submitDisabled?: boolean;
  onSkip: () => void;
  onHintVote?: () => void;
  canSkipVote?: boolean;
  skipActionLabel?: string;
  canHintVote?: boolean;
  hintActionLabel?: string;
  onNext: () => void;
  showNextButton?: boolean;
  nextDisabled?: boolean;
  nextLabel?: string;
  onExit: () => void;
  onIntroFinished?: () => void;
  soloStats?: { correct: number };
  allowChatDuringFeedback?: boolean;
}) {
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [skipVoteLocked, setSkipVoteLocked] = useState(false);
  const [hintVoteLocked, setHintVoteLocked] = useState(false);
  const hint = quiz?.hint?.[0] ?? "힌트 없음";
  const category = toKoreanCategoryLabel(String(quiz?.category ?? "-"));
  const detailCategory = String(quiz?.detailCategory ?? "").trim();
  const categoryDisplay = detailCategory ? `${category} / ${detailCategory}` : category;
  const loadingLike = phase === "loading";
  const showAnswerActive = phase === "showAnswer";
  const waitingForQuiz = !quiz || loadingLike;
  const initialMultiWaiting = waitingForQuiz && Boolean(syncInfo?.message);
  const countdownActive = phase === "countdown" || (countdown ?? 0) > 0;
  const introActive = phase === "intro";
  const actionButtonsVisible = !waitingForQuiz && !showAnswerActive && !introActive;
  const canType = allowChatDuringFeedback ? true : (!waitingForQuiz && !countdownActive && !showAnswerActive);
  const submitLocked = allowChatDuringFeedback ? false : Boolean(submitDisabled);
  const messages = chatMessages ?? [];
  const primaryAnswer = revealedAnswers?.[0] ?? quiz?.answer?.[0] ?? "";
  const skipButtonLabel = voteInfo?.skipProgress
    ? `${skipActionLabel ?? "문제 스킵"} ${voteInfo.skipProgress}`
    : `${skipActionLabel ?? "문제 스킵"}`;
  const hintButtonLabel = voteInfo?.hintProgress
    ? `${hintActionLabel ?? "힌트 투표"} ${voteInfo.hintProgress}`
    : `${hintActionLabel ?? "힌트 투표"}`;
  const chatBodyRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const scoreboardRows = liveScores ?? [];

  useEffect(() => {
    const node = chatBodyRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages]);

  useEffect(() => {
    setSkipVoteLocked(false);
    setHintVoteLocked(false);
  }, [index, quiz?.id]);

  useEffect(() => {
    if (phase === "countdown" || phase === "finished") {
      setShowAudioSettings(false);
    }
  }, [phase]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;

      const inputEl = inputRef.current;
      if (!inputEl) return;

      const target = event.target as HTMLElement | null;
      const isAnyEditableTarget = target
        ? (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
        : false;
      const isInputFocused = document.activeElement === inputEl;
      const key = event.key.toLowerCase();

      if ((key === "s" || key === "h") && !isInputFocused) {
        if (isAnyEditableTarget) return;
        if (!actionButtonsVisible) return;
        audioManager.unlockForUserGesture();

        if (key === "s") {
          if (canSkipVote === false) return;
          event.preventDefault();
          onSkip();
          return;
        }

        if (key === "h" && onHintVote) {
          if (canHintVote === false) return;
          event.preventDefault();
          onHintVote();
          return;
        }
      }

      if (key !== "enter") return;
      audioManager.unlockForUserGesture();

      if (isInputFocused) {
        if (!input.trim()) {
          event.preventDefault();
          inputEl.blur();
          return;
        }
        if (!canType || !input.trim() || submitLocked) return;
        event.preventDefault();
        onSubmit();
        return;
      }

      if (isAnyEditableTarget) return;
      if (!canType) return;

      event.preventDefault();
      inputEl.focus();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [actionButtonsVisible, canHintVote, canSkipVote, canType, input, onHintVote, onSkip, onSubmit, submitLocked]);

  if (countdownActive) {
    return (
      <section className="game-screen game-screen-dark game-countdown-screen">
        <div key={countdown} className="game-countdown-number-wrap">
          <span className="game-countdown-number-stroke">{countdown}</span>
          <span className="game-countdown-number-fill">{countdown}</span>
        </div>
      </section>
    );
  }

  return (
    <section className="game-screen game-screen-dark game-screen-mobile">
      {scoreboardRows.length > 0 && (
        <aside className="game-scoreboard-panel game-dark-panel" aria-label="참가 유저 점수">
          <div className="game-scoreboard-panel__header">
            <strong>참가 유저</strong>
            <span>{scoreboardRows.length}명</span>
          </div>
          <div className="game-scoreboard-panel__list">
            {scoreboardRows.map((row, rowIndex) => {
              const rank = rowIndex + 1;
              const isMe = currentUserName ? row.name === currentUserName : false;
              return (
                <div key={`${row.name}:${rowIndex}`} className={`game-scoreboard-item${isMe ? " is-me" : ""}${rank <= 3 ? " is-top" : ""}`}>
                  <div className="game-scoreboard-item__main">
                    <span className={`game-scoreboard-item__rank rank-${Math.min(rank, 4)}`}>{rank}</span>
                    <div className="game-scoreboard-item__meta">
                      <div className="game-scoreboard-item__name-row">
                        <span className="game-scoreboard-item__name">{row.name}</span>
                        {isMe && <span className="game-scoreboard-item__me">나</span>}
                      </div>
                    </div>
                  </div>
                  <span className="game-scoreboard-item__score">{row.score}점</span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      <div className="game-screen-top">
        {initialMultiWaiting ? <div aria-hidden="true" /> : <h2 className="game-quiz-progress">{index + 1} / {total}</h2>}
        <div className="game-top-actions">
          <button
            type="button"
            className="text-button game-audio-button"
            onClick={() => setShowAudioSettings((prev) => !prev)}
            aria-label="인게임 오디오 설정"
            aria-pressed={showAudioSettings}
          >
            🔊
          </button>
          <button className="text-button game-exit-button" onClick={onExit}>
            나가기
          </button>
        </div>
      </div>

      {showAudioSettings && (
        <div className="game-audio-popover" role="dialog" aria-label="인게임 오디오 설정">
          <div className="game-audio-popover__header">
            <strong>오디오 설정</strong>
            <button type="button" className="game-audio-popover__close" onClick={() => setShowAudioSettings(false)}>
              닫기
            </button>
          </div>
          <AudioSettingsPanel />
        </div>
      )}

      <section className={introActive ? "game-quiz-panel game-dark-panel game-quiz-panel-intro" : "game-quiz-panel game-dark-panel"}>
        {introActive ? (
          <DifficultyIntro
            inline={true}
            key={`${index}:${quiz?.id ?? "no-id"}`}
            difficulty={String(quiz?.difficulty ?? "normal")}
            onFinished={onIntroFinished ?? (() => undefined)}
          />
        ) : (
        <>
        {!initialMultiWaiting && <p className="game-play-guide">문제를 듣고 답을 맞혀주세요</p>}
        {initialMultiWaiting ? (
          <p className="game-info-text">{syncInfo?.message}{syncInfo && syncInfo.totalMembers > 0 ? ` (${syncInfo.readyCount}/${syncInfo.totalMembers})` : ""}</p>
        ) : showAnswerActive ? (
          <p className="game-answer-focus">{primaryAnswer || "-"}</p>
        ) : (
          <>
            <p className="game-info-text">남은시간</p>
            <p className="game-info-text">{remainingTime}</p>
            {!waitingForQuiz && (
              <p className="game-info-text">
                <span className="game-info-label">카테고리 : </span>
                <span>{categoryDisplay}</span>
              </p>
            )}
            {!waitingForQuiz && (
              <p className={hintVisible ? "game-info-text game-info-hint-row" : "game-info-text game-info-hint-row game-info-hint-row-hidden"}>
                <span className="game-info-label">힌트 : </span>
                <span>{hintVisible ? hint : " "}</span>
              </p>
            )}
            {syncInfo && <p className="game-info-text">{syncInfo.message}{syncInfo.totalMembers > 0 ? ` (${syncInfo.readyCount}/${syncInfo.totalMembers})` : ""}</p>}
            {voteInfo && (
              <p className="game-info-text">
                스킵 {voteInfo.skipCount}/{voteInfo.voteTarget > 0 ? voteInfo.voteTarget : "-"} · 힌트 {voteInfo.hintCount}/{voteInfo.voteTarget > 0 ? voteInfo.voteTarget : "-"}
              </p>
            )}
            {liveScores && liveScores.length > 0 && <p className="game-info-text">현재 1위: {liveScores[0].name} ({liveScores[0].score})</p>}
            {waitingForQuiz && <p className="game-info-text">문제를 동기화하는 중입니다...</p>}
          </>
        )}
        </>
        )}
      </section>

      <section className="game-chat-panel game-dark-panel">
        <div className="game-chat-body" ref={chatBodyRef}>
          {messages.length > 0 && <ChatMessages messages={messages} isIngame={true} />}
        </div>
      </section>

      {!waitingForQuiz && !showAnswerActive && !introActive ? (
        <div className="inline-action game-action-row">
          <button
            className="secondary-button"
            onClick={() => {
              audioManager.unlockForUserGesture();
              setSkipVoteLocked(true);
              onSkip();
            }}
            disabled={canSkipVote === false || skipVoteLocked}
          >
            {`(S) ${skipButtonLabel}`}
          </button>
          {onHintVote && (
            <button
              className="secondary-button"
              onClick={() => {
                audioManager.unlockForUserGesture();
                setHintVoteLocked(true);
                onHintVote();
              }}
              disabled={canHintVote === false || hintVoteLocked}
            >
              {`(H) ${hintButtonLabel}`}
            </button>
          )}
        </div>
      ) : (
        <div className="game-action-row-spacer" aria-hidden />
      )}

      <form
        className="game-input-bar game-input-bottom"
        onSubmit={(event) => {
          event.preventDefault();
          audioManager.unlockForUserGesture();
          if (!canType || !input.trim() || submitLocked) return;
          onSubmit();
        }}
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onFocus={() => audioManager.unlockForUserGesture()}
          disabled={!canType}
          placeholder={waitingForQuiz || countdownActive || introActive || showAnswerActive ? "채팅을 입력하세요" : "정답을 입력하세요"}
        />
        <button className="primary-button" type="submit" disabled={!canType || !input.trim() || submitLocked}>
          전송
        </button>
      </form>
    </section>
  );
}

export function ResultScreen({
  result,
  leaderboard,
  onRetry,
  onExit,
  showRetry = false,
  recommendEnabled = false,
  recommendCount = 0,
  maxRecommendCount = 5,
  recommendLoading = false,
  onRecommend,
}: {
  result: PlayResult | null;
  leaderboard?: Array<{ name: string; score: number }>;
  onRetry: () => void;
  onExit: () => void;
  showRetry?: boolean;
  recommendEnabled?: boolean;
  recommendCount?: number;
  maxRecommendCount?: number;
  recommendLoading?: boolean;
  onRecommend?: () => void;
}) {
  const clampedRecommendCount = Math.max(0, Math.min(maxRecommendCount, recommendCount));
  const recommendCompleted = clampedRecommendCount >= maxRecommendCount;
  const title = result?.mode === "multi" ? "게임 종료" : "결과";
  const exitLabel = result?.mode === "multi" ? "대기실로" : "홈으로 돌아가기";
  const [showFullLeaderboard, setShowFullLeaderboard] = useState(false);
  const leaderboardRows = leaderboard ?? [];
  const topRows = leaderboardRows.slice(0, 3);
  const otherRows = leaderboardRows.slice(3);

  return (
    <section className="hero-shell">
      <div className="hero-card">
        <h2>{title}</h2>
        <p>{result?.quizbookTitle ?? "퀴즈"}</p>
        <p>
          정답 {result?.correct ?? 0} / {result?.total ?? 0}
        </p>
        <p>
          스킵 {result?.skipped ?? 0} · 시간초과 {result?.timeout ?? 0}
        </p>
        <p>획득 코인 +{(result?.earnedCoins ?? 0) + (result?.dailyBonusCoins ?? 0)}</p>
        {(result?.dailyBonusCoins ?? 0) > 0 && <p>오늘의 퀴즈 보너스 +{result?.dailyBonusCoins ?? 0}</p>}

        <div className="result-grid">
          <section className="card">
            <h3>카테고리 통계</h3>
            {(result?.categoryStats ?? []).map((row) => (
              <div key={`cat-${row.key}`} className="list-row">
                <span>{toKoreanCategoryLabel(row.key)}</span>
                <strong>
                  {row.solved}/{row.total}
                </strong>
              </div>
            ))}
          </section>

          <section className="card">
            <h3>난이도 통계</h3>
            {(result?.difficultyStats ?? []).map((row) => (
              <div key={`diff-${row.key}`} className="list-row">
                <span>{row.key}</span>
                <strong>
                  {row.solved}/{row.total}
                </strong>
              </div>
            ))}
          </section>

          {result?.mode === "multi" && (
            <section className="card">
              <h3>멀티 점수판</h3>
              {leaderboardRows.length === 0 && <p>점수 집계 중...</p>}
              {topRows.map((row, index) => (
                <div key={`top-${row.name}-${index}`} className="list-row">
                  <span>{index + 1}위 {row.name}</span>
                  <strong>{row.score}</strong>
                </div>
              ))}
              {otherRows.length > 0 && (
                <button className="secondary-button" onClick={() => setShowFullLeaderboard(true)}>
                  전체 결과 보기
                </button>
              )}
            </section>
          )}
        </div>

        {recommendEnabled && (
          <section className="card">
            <h3>재밌었다면 추천해주세요!</h3>
            <p>
              {clampedRecommendCount} / {maxRecommendCount}
            </p>
            <button
              className="secondary-button"
              onClick={onRecommend}
              disabled={recommendLoading || recommendCompleted || !onRecommend}
            >
              추천하기
            </button>
          </section>
        )}

        <div className="inline-action">
          {showRetry && (
            <button className="secondary-button" onClick={onRetry}>
              다시 도전
            </button>
          )}
          <button className="primary-button" onClick={onExit}>
            {exitLabel}
          </button>
        </div>
      </div>
      {showFullLeaderboard && (
        <div className="modal-backdrop" onClick={() => setShowFullLeaderboard(false)}>
          <div className="modal-card dialog-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>전체 결과</h3>
            </div>
            <div className="modal-content dialog-body">
              {leaderboardRows.map((row, index) => (
                <div key={`full-${row.name}-${index}`} className="list-row">
                  <span>{index + 1}위 {row.name}</span>
                  <strong>{row.score}</strong>
                </div>
              ))}
            </div>
            <div className="dialog-actions">
              <button className="primary-button" onClick={() => setShowFullLeaderboard(false)}>닫기</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}




