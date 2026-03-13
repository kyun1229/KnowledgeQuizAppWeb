import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../lib/api/httpClient";
import { fetchHintProgress, fetchSkipProgress } from "../lib/api/quizApi";
import {
  createQuizbook,
  createQuizzes,
  deleteMyQuizbook,
  fetchQuizzesByQuizbookId,
  incrementQuizbookRecommendedCount,
  updateUserProfile,
} from "../lib/api/supabaseApi";
import type { Quiz as DbQuiz } from "../lib/models/quiz";
import type { Quizbook as DbQuizbook } from "../lib/models/quizbook";
import type { CategoryStats, QuizStats, UserProfile as DbUserProfile } from "../lib/models/userProfile";
import { useAchievements } from "../lib/providers/useAchievements";
import { useQuizbookList, useQuizbookSearch } from "../lib/providers/useQuizbooks";
import { useUserProfile } from "../lib/providers/useUserProfile";
import { useUserSession } from "../lib/providers/useUserSession";
import { useNotifications } from "../lib/state/notificationContext";
import { supabase } from "../lib/supabase/client";
import { ToastLayer } from "../lib/ui/ToastLayer";
import { withRetry } from "../lib/utils/retry";
import { ttsService } from "../lib/function/ttsService";
import { audioManager, BgmTrack, SoundEffect } from "../lib/function/audioManager";
import { VideoPreloader } from "../lib/function/videoPreloader";
import { getLocalQuizbooks, getLocalQuizzesByQuizbookId } from "../lib/local/localQuizData";
import {
  PlayingScreen,
  QuizbookRecommendStage,
  type PlayResult,
  QuizIntroScreen,
  ResultScreen,
} from "./components/PlayScreens";
import {
  ConfirmDialog,
  SimpleScreen,
  MyInfoDialog,
  NavButton,
} from "./components/CommonScreens";
import { IntroduceScreen } from "./screens/IntroduceScreen";
import {
} from "./components/Tabs";
import { MainTabScreen } from "./screens/tabs/MainTabScreen";
import { SoloTabScreen } from "./screens/tabs/SoloTabScreen";
import { MultiTabScreen } from "./screens/tabs/MultiTabScreen";
import { QuizbookTabScreen } from "./screens/tabs/QuizbookTabScreen";
import { ProfileTabScreen } from "./screens/tabs/ProfileTabScreen";
import { StartScreen } from "./screens/StartScreen";
import { SignupAndLoginScreen } from "./screens/SignupAndLoginScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { AchievementScreen } from "./screens/tabs/profile/AchievementScreen";
import { MySavedQuizbookScreen } from "./screens/tabs/quizbook/MySavedQuizbookScreen";
import { MyQuizbookScreen } from "./screens/tabs/quizbook/MyQuizbookScreen";
import { QuizbookSearchScreen } from "./screens/tabs/quizbook/QuizbookSearchScreen";
import { MakingQuizbookScreen } from "./screens/tabs/quizbook/MakingQuizbookScreen";
import { fetchPlayingUsers, leaveRoom } from "../lib/api/roomApi";
import { dispatchMultiCommand } from "../lib/game/multiPlayerAdapter";
import { usePlaySessionMachine } from "../lib/game/usePlaySessionMachine";
import { useMultiRealtimeEventHandler } from "./hooks/useMultiRealtimeEventHandler";
import { usePlayFlowActions } from "./hooks/usePlayFlowActions";
import { isSupabaseConfigured } from "../lib/supabase/client";
import "./mobile.css";

type AppScreen = "auth" | "start" | "app" | "introduce" | "quiz-intro" | "playing" | "recommend" | "result";
type TabKey = "main" | "solo" | "multi" | "quizbook" | "profile";
type PlayMode = "solo" | "multi";

type UserProfile = {
  id: string;
  isMember: boolean;
  email: string;
  nickname: string;
  joinedAt: string;
  coins: number;
};

type Quizbook = {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  questionCount: number;
  official: boolean;
  certified?: boolean;
  comment?: string;
  creator?: string;
  tags?: string[];
  playedCount?: number;
  recommendedCount?: number;
  isPublic?: boolean;
  isDeleted?: boolean;
};

type PlayContext = { mode: PlayMode; quizbook: Quizbook; roomId?: string; isHost?: boolean };
type AchievementView = {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  currentProgress: number;
  targetProgress: number;
  isCompleted: boolean;
  isAchieved: boolean;
  tier: "bronze" | "silver" | "gold" | "diamond";
  isHidden: boolean;
  groupId?: string;
  groupTitle?: string;
  stage: number;
  totalStages: number;
  displayOrder: number;
};

function normalizeAnswer(value: string): string {
  return value.toLowerCase().replace(/\s+/g, "");
}

function normalizeIntroDifficulty(value?: string): string {
  const raw = String(value ?? "normal").trim().toLowerCase();
  const plain = raw.includes(".") ? raw.split(".").pop() ?? raw : raw;
  if (plain === "hard") return "expert";
  if (plain === "전설") return "legend";
  if (plain === "신화") return "mythic";
  if (plain === "오메가") return "omega";
  return plain;
}

function isDailyQuizbookId(quizbookId: string): boolean {
  return quizbookId.startsWith("daily_quizbook_");
}

function mergeUniqueStrings(...lists: string[][]): string[] {
  const set = new Set<string>();
  for (const list of lists) {
    for (const item of list) {
      const value = String(item ?? "").trim();
      if (value) set.add(value);
    }
  }
  return Array.from(set);
}

function incrementStats(target: Record<string, CategoryStats>, key: string, solvedDelta: number, encounteredDelta: number) {
  const current = target[key] ?? { solved: 0, encountered: 0 };
  target[key] = {
    solved: current.solved + solvedDelta,
    encountered: current.encountered + encounteredDelta,
  };
}

function buildResultStatRows(
  quizzes: DbQuiz[],
  solvedIds: string[],
  keySelector: (quiz: DbQuiz) => string
): Array<{ key: string; solved: number; total: number }> {
  const solvedSet = new Set(solvedIds);
  const map = new Map<string, { solved: number; total: number }>();
  for (const quiz of quizzes) {
    const key = keySelector(quiz);
    const row = map.get(key) ?? { solved: 0, total: 0 };
    row.total += 1;
    const quizId = quiz.id ? String(quiz.id) : "";
    if (quizId && solvedSet.has(quizId)) row.solved += 1;
    map.set(key, row);
  }
  return Array.from(map.entries())
    .map(([key, value]) => ({ key, solved: value.solved, total: value.total }))
    .sort((a, b) => b.solved - a.solved);
}

function buildQuizStatsPatch(current: QuizStats, quizzes: DbQuiz[], solvedIds: string[], encounteredIds: string[]): QuizStats {
  const next: QuizStats = {
    category: { ...current.category },
    difficulty: { ...current.difficulty },
  };

  const solvedSet = new Set(solvedIds);
  const encounteredSet = new Set(encounteredIds);

  for (const quiz of quizzes) {
    const quizId = quiz.id ? String(quiz.id) : "";
    if (!quizId || !encounteredSet.has(quizId)) continue;
    const category = String(quiz.category ?? "knowledge");
    const difficulty = String(quiz.difficulty ?? "normal");
    const solvedDelta = solvedSet.has(quizId) ? 1 : 0;
    incrementStats(next.category, category, solvedDelta, 1);
    incrementStats(next.difficulty, difficulty, solvedDelta, 1);
  }

  return next;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "요청 처리 중 오류가 발생했습니다.";
}

function toUiProfile(userEmail: string, userCreatedAt: string, dbProfile: DbUserProfile | null): UserProfile {
  if (!dbProfile) {
    return {
      id: "",
      isMember: false,
      email: userEmail,
      nickname: "게스트",
      joinedAt: userCreatedAt ? userCreatedAt.slice(0, 10) : "",
      coins: 0,
    };
  }

  return {
    id: dbProfile.id,
    isMember: true,
    email: userEmail,
    nickname: dbProfile.nickname || "퀴즈유저",
    joinedAt: dbProfile.createdAt.slice(0, 10),
    coins: dbProfile.coins,
  };
}

function toUiQuizbook(item: DbQuizbook): Quizbook {
  const category = item.tags[0] || "상식";
  const difficulty = item.tags[1] || "일반";
  return {
    id: item.id,
    title: item.title,
    category,
    difficulty,
    questionCount: item.howManyQuizs,
    official: item.isOfficial,
    certified: item.isCertified,
    comment: item.comment,
    creator: item.userName,
    tags: item.tags,
    playedCount: item.howManyPlayed,
    recommendedCount: item.howManyRecommended,
    isPublic: item.isPublic,
    isDeleted: item.isDeleted,
  };
}

function getOrCreateLocalUid(): string {
  const key = "kqa-user-uid";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

const APP_TOPBAR_MARQUEE_DURATION_SECONDS = 110.5;
const APP_TOPBAR_MARQUEE_STARTED_AT = Date.now();

export function App() {
  audioManager.init();
  const supabaseConfigured = isSupabaseConfigured();
  const { notifications, unreadCount, markAsRead, markAllAsRead, addInfo, addAchievement } = useNotifications();
  const [screen, setScreen] = useState<AppScreen>("auth");
  const [tab, setTab] = useState<TabKey>("main");
  const [playContext, setPlayContext] = useState<PlayContext | null>(null);
  const [showMyInfo, setShowMyInfo] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAchievements, setShowAchievements] = useState(false);
  const [showQuizbookSearch, setShowQuizbookSearch] = useState(false);
  const [showMakingQuizbook, setShowMakingQuizbook] = useState(false);
  const [showSavedQuizbookScreen, setShowSavedQuizbookScreen] = useState(false);
  const [showMyQuizbookScreen, setShowMyQuizbookScreen] = useState(false);
  const [confirmExitPlaying, setConfirmExitPlaying] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [quizbookForcedType, setQuizbookForcedType] = useState<"official" | "all" | "my" | undefined>(undefined);
  const [busy, setBusy] = useState("");
  const [playInput, setPlayInput] = useState("");
  const [playLoading, setPlayLoading] = useState(false);
  const [playError, setPlayError] = useState("");
  const [playResult, setPlayResult] = useState<PlayResult | null>(null);
  const [recommendCount, setRecommendCount] = useState(0);
  const [recommendSaving, setRecommendSaving] = useState(false);
  const [playRewardApplied, setPlayRewardApplied] = useState(false);
  const [multiLeaderboard, setMultiLeaderboard] = useState<Array<{ name: string; score: number }>>([]);

  const { loading: sessionLoading, user, userNickname } = useUserSession();
  const fallbackNickname = useMemo(() => (userNickname || user?.email?.split("@")[0] || "퀴즈유저").slice(0, 12), [user?.email, userNickname]);
  const { profile: dbProfile, loading: profileLoading, patch, refresh } = useUserProfile(user?.id ?? "", fallbackNickname);
  const { quizbooks: dbQuizbooks, loading: quizbooksLoading, refresh: refreshQuizbooks } = useQuizbookList();
  const {
    items: searchedQuizbooks,
    loading: searchLoading,
    loadingMore: searchLoadingMore,
    hasMore: searchHasMore,
    error: searchError,
    search: searchQuizbooks,
    loadMore: loadMoreQuizbooks,
    refresh: refreshSearchQuizbooks,
    addById: fetchQuizbookByIdForSearch,
  } = useQuizbookSearch(user?.id);
  const {
    items: achievements,
    claimableCount,
    loading: achievementsLoading,
    error: achievementsError,
    refresh: refreshAchievements,
    tab: achTab,
    setTab: setAchTab,
  } = useAchievements(dbProfile);
  const multiGameOverHandledRef = useRef(false);
  const multiLastQuizIndexRef = useRef<number>(-1);
  const multiResolvedQuizIndicesRef = useRef<Set<number>>(new Set());
  const playCountdownShownRef = useRef(false);
  const playCountdownSfxPlayedRef = useRef(false);
  const spokenQuizKeyRef = useRef("");
  const pendingTtsQuizKeyRef = useRef("");
  const ttsStartedRef = useRef(false);
  const latestPhaseRef = useRef<"loading" | "countdown" | "intro" | "playing" | "showAnswer" | "finished">("loading");
  const latestQuizIndexRef = useRef(0);
  const latestTimeLeftRef = useRef(0);
  const latestQuizPlayTimeRef = useRef(0);
  const prevPlayingTimeLeftRef = useRef<number | null>(null);
  const tickQuizIndexRef = useRef<number>(-1);
  const playedFeedbackSfxKeyRef = useRef("");
  const multiIntroAckKeyRef = useRef("");
  const prevQuizIndexRef = useRef<number>(-1);
  const prevPhaseRef = useRef<"loading" | "countdown" | "intro" | "playing" | "showAnswer" | "finished">("loading");
  const pendingSavedToggleIdsRef = useRef<Set<string>>(new Set());
  const pendingDeleteMyQuizbookIdsRef = useRef<Set<string>>(new Set());
  const marqueeAnimationDelay = useRef(
    `${-((Date.now() - APP_TOPBAR_MARQUEE_STARTED_AT) / 1000) % APP_TOPBAR_MARQUEE_DURATION_SECONDS}s`
  );

  const profile = useMemo(() => toUiProfile(user?.email ?? "", user?.created_at ?? "", dbProfile), [user?.email, user?.created_at, dbProfile]);
  const quizbooks = useMemo(() => {
    const merged = [...getLocalQuizbooks(), ...dbQuizbooks];
    const deduped = new Map<string, DbQuizbook>();
    for (const item of merged) {
      deduped.set(item.id, item);
    }
    return Array.from(deduped.values()).map(toUiQuizbook);
  }, [dbQuizbooks]);
  const savedIds = useMemo(
    () => (supabaseConfigured ? dbProfile?.savedQuizbooks ?? [] : getLocalQuizbooks().map((item) => item.id)),
    [dbProfile?.savedQuizbooks, supabaseConfigured]
  );
  const myQuizbookIds = dbProfile?.myQuizbooks ?? [];
  const savedQuizbooks = useMemo(() => quizbooks.filter((q) => savedIds.includes(q.id)), [quizbooks, savedIds]);
  const myQuizbooks = useMemo(() => quizbooks.filter((q) => myQuizbookIds.includes(q.id)), [myQuizbookIds, quizbooks]);
  const defaultQuizbook = savedQuizbooks[0] ?? quizbooks[0] ?? null;
  const playUserUid = user?.id ?? getOrCreateLocalUid();
  const isPlayOverlayOpen = screen === "quiz-intro" || screen === "playing" || screen === "recommend" || screen === "result";
  const {
    playSessionState,
    setPlaySessionState,
    patchPlaySession,
    resetPlaySession,
    loadQuizzes,
    startCountdown,
    tickCountdownStep,
    tickTimeStep,
    moveToNextQuiz,
    dispatchGameEvent,
    currentQuizzes,
    currentQuizIndex,
    currentQuiz,
    playTimeLeft,
    playCountdownSeconds,
    playHintRevealed,
    playCanSkip,
    playCanHint,
  } = usePlaySessionMachine({
    screen,
    playMode: playContext?.mode,
    onSoloTimeout: () => {
      const quiz = currentQuiz;
      if (!quiz || playSessionState.phase === "showAnswer") return;
      ttsService.stop();
      patchPlaySession({ revealedAnswers: quiz.answer.map((item) => String(item)), externalCorrect: false });
      dispatchGameEvent({ type: "show_answer", reason: "timeout" });
    },
    onShowAnswerElapsed: () => {
      ttsService.stop();
      nextPlayQuizRef.current?.();
    },
  });
  const multiSyncMessage = playSessionState.syncMessage;
  const multiReadyCount = playSessionState.readyCount;
  const multiTotalMembers = playSessionState.totalMembers;
  const multiNextPending = playSessionState.nextPending;
  const multiLiveScores = playSessionState.liveScores;
  const multiSubmittingAnswer = playSessionState.submittingAnswer;
  const multiSubmittingSkip = playSessionState.submittingSkip;
  const multiSubmittingHint = playSessionState.submittingHint;
  const currentQuizId = currentQuiz?.id ? String(currentQuiz.id) : "";
  const currentQuizExplanation = String(currentQuiz?.explanation ?? "").trim();
  const multiSubmitLocked =
    playContext?.mode === "multi" &&
    (multiSubmittingAnswer || multiNextPending || Boolean(playSessionState.errorMessage) || playSessionState.phase !== "playing");

  useEffect(() => {
    latestPhaseRef.current = playSessionState.phase;
    latestQuizIndexRef.current = currentQuizIndex;
    latestTimeLeftRef.current = playTimeLeft;
    latestQuizPlayTimeRef.current = Math.max(1, Number(currentQuiz?.playTime ?? 60));
  }, [currentQuiz?.playTime, currentQuizIndex, playSessionState.phase, playTimeLeft]);

  const stopScheduledTts = useCallback(() => {
    ttsService.stop();
  }, []);

  const queueTtsForQuiz = useCallback(
    (quizIndex: number) => {
      if (!currentQuizId || !currentQuizExplanation) return;
      const quizKey = `${playContext?.mode ?? "solo"}:${playContext?.roomId ?? "single"}:${quizIndex}:${currentQuizId}`;
      pendingTtsQuizKeyRef.current = quizKey;
      spokenQuizKeyRef.current = quizKey;
      ttsStartedRef.current = false;
    },
    [currentQuizExplanation, currentQuizId, playContext?.mode, playContext?.roomId]
  );

  const booting = sessionLoading || (Boolean(user) && profileLoading);

  useEffect(() => {
    if (sessionLoading) return;
    if (!user) {
      setScreen("auth");
      setTab("main");
      return;
    }
    setScreen((prev) =>
      prev === "introduce" || prev === "quiz-intro" || prev === "playing" || prev === "recommend" || prev === "result"
        ? prev
        : prev === "app"
          ? "app"
          : "start"
    );
  }, [sessionLoading, user]);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash.startsWith("tab:")) {
      const nextTab = hash.replace("tab:", "") as TabKey;
      if (["main", "solo", "multi", "quizbook", "profile"].includes(nextTab)) {
        setTab(nextTab);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (event.state?.screen === "start") {
        setScreen("start");
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const overlay = screen === "app" || screen === "auth" || screen === "start" ? "" : `/${screen}`;
    window.location.hash = `tab:${tab}${overlay}`;
  }, [screen, tab]);

  useEffect(() => {
    if (screen === "playing") {
      if (playSessionState.phase === "countdown" || playSessionState.phase === "intro" || playSessionState.phase === "showAnswer") {
        audioManager.stopBgm();
        return;
      }
      if (playSessionState.phase === "playing") {
        audioManager.playBgm(BgmTrack.InGame);
        return;
      }
      audioManager.stopBgm();
      return;
    }
    if (screen === "result") {
      audioManager.playBgm(BgmTrack.InGame);
      return;
    }
    audioManager.playBgm(BgmTrack.Lobby);
  }, [playSessionState.phase, screen]);

  useEffect(() => {
    patchPlaySession({ errorMessage: playError });
  }, [patchPlaySession, playError]);

  useEffect(() => {
    if (screen !== "playing" || playSessionState.phase !== "countdown" || playCountdownSeconds <= 0) {
      playCountdownSfxPlayedRef.current = false;
      return;
    }
    if (playCountdownSfxPlayedRef.current) return;
    playCountdownSfxPlayedRef.current = true;
    audioManager.playSfx(SoundEffect.GameStart);
  }, [playCountdownSeconds, playSessionState.phase, screen]);

  useEffect(() => {
    if (screen !== "playing") return;
    if (playSessionState.phase !== "countdown") return;
    if (!currentQuiz) return;
    void VideoPreloader.instance.preload(normalizeIntroDifficulty(String(currentQuiz.difficulty ?? "normal")));
  }, [currentQuiz, playSessionState.phase, screen]);

  useEffect(() => {
    if (screen !== "playing") return;
    if (playSessionState.phase !== "showAnswer") return;
    const nextQuiz = currentQuizzes[currentQuizIndex + 1];
    if (!nextQuiz) return;
    void VideoPreloader.instance.preload(normalizeIntroDifficulty(String(nextQuiz.difficulty ?? "normal")));
  }, [currentQuizIndex, currentQuizzes, playSessionState.phase, screen]);

  useEffect(() => {
    if (screen !== "playing" || playSessionState.phase !== "playing") {
      prevPlayingTimeLeftRef.current = null;
      tickQuizIndexRef.current = -1;
      return;
    }
    if (tickQuizIndexRef.current !== currentQuizIndex) {
      tickQuizIndexRef.current = currentQuizIndex;
      prevPlayingTimeLeftRef.current = playTimeLeft;
      return;
    }
    const prev = prevPlayingTimeLeftRef.current;
    if (prev === 6 && playTimeLeft === 5) {
      audioManager.playSfx(SoundEffect.Tick);
    }
    prevPlayingTimeLeftRef.current = playTimeLeft;
  }, [currentQuizIndex, playSessionState.phase, playTimeLeft, screen]);

  useEffect(() => {
    if (screen !== "playing") {
      stopScheduledTts();
      prevQuizIndexRef.current = -1;
      ttsStartedRef.current = false;
      pendingTtsQuizKeyRef.current = "";
      return;
    }
    if (prevQuizIndexRef.current !== -1 && prevQuizIndexRef.current !== currentQuizIndex) {
      stopScheduledTts();
    }
    prevQuizIndexRef.current = currentQuizIndex;
  }, [currentQuizIndex, screen, stopScheduledTts]);

  useEffect(() => {
    if (screen !== "playing") return;
    const shouldHardStop =
      multiNextPending ||
      playSessionState.phase === "finished" ||
      playSessionState.phase === "loading";
    if (shouldHardStop) {
      stopScheduledTts();
      ttsStartedRef.current = false;
      pendingTtsQuizKeyRef.current = "";
    }
  }, [multiNextPending, playSessionState.phase, screen, stopScheduledTts]);

  useEffect(() => {
    if (screen !== "playing") return;
    if (playSessionState.phase !== "showAnswer") return;
    audioManager.stopAllSfx();
    stopScheduledTts();
    ttsStartedRef.current = false;
  }, [playSessionState.phase, screen, stopScheduledTts]);

  useEffect(() => {
    if (screen !== "playing") {
      playedFeedbackSfxKeyRef.current = "";
      return;
    }
    if (playSessionState.phase !== "showAnswer") return;

    const feedbackKey = `${currentQuizIndex}:${currentQuiz?.id ?? "no-id"}:${playSessionState.endReason}`;
    if (playedFeedbackSfxKeyRef.current === feedbackKey) return;
    playedFeedbackSfxKeyRef.current = feedbackKey;

    if (playSessionState.endReason === "correct") {
      audioManager.playSfx(SoundEffect.Correct);
      return;
    }
    if (playSessionState.endReason === "timeout") {
      audioManager.playSfx(SoundEffect.TimeUp);
      return;
    }
    if (playSessionState.endReason === "skip") {
      audioManager.playSfx(SoundEffect.Skip);
    }
  }, [currentQuiz, currentQuizIndex, playSessionState.endReason, playSessionState.phase, screen]);

  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = playSessionState.phase;

    if (screen !== "playing") {
      spokenQuizKeyRef.current = "";
      pendingTtsQuizKeyRef.current = "";
      ttsStartedRef.current = false;
      stopScheduledTts();
      return;
    }

    if (playSessionState.phase === "intro" && prevPhase !== "intro") {
      spokenQuizKeyRef.current = "";
      pendingTtsQuizKeyRef.current = "";
      ttsStartedRef.current = false;
      stopScheduledTts();
      return;
    }

    if (playContext?.mode === "multi" && playSessionState.phase === "playing" && prevPhase === "intro") {
      queueTtsForQuiz(currentQuizIndex);
    }

    if (playSessionState.phase === "showAnswer" && prevPhase === "playing") {
      stopScheduledTts();
      pendingTtsQuizKeyRef.current = "";
      ttsStartedRef.current = false;
      return;
    }

    if (playSessionState.phase !== "playing" || !currentQuizId || !currentQuizExplanation) {
      return;
    }

    const quizKey = `${playContext?.mode ?? "solo"}:${playContext?.roomId ?? "single"}:${currentQuizIndex}:${currentQuizId}`;
    if (pendingTtsQuizKeyRef.current !== quizKey) {
      return;
    }
    if (ttsStartedRef.current) {
      return;
    }
    const playTime = Math.max(1, Number(currentQuiz?.playTime ?? 60));
    if (playTimeLeft > playTime - 2) {
      return;
    }

    audioManager.playBgm(BgmTrack.InGame);
    ttsStartedRef.current = true;
    pendingTtsQuizKeyRef.current = "";
    void ttsService.repeatAndCancelWithOption(currentQuizExplanation, {
      repeatDelayMs: 2000,
      shouldContinue: () =>
        screen === "playing" &&
        latestPhaseRef.current === "playing" &&
        latestQuizIndexRef.current === currentQuizIndex,
      difficulty: currentQuiz?.difficulty,
    });

  }, [
    currentQuiz?.difficulty,
    currentQuizExplanation,
    currentQuizId,
    currentQuizIndex,
    playTimeLeft,
    playSessionState.phase,
    screen,
    stopScheduledTts,
    playContext?.mode,
    playContext?.roomId,
    queueTtsForQuiz,
  ]);

  useEffect(() => {
    if (!user) return;
    void searchQuizbooks({ type: "all", searchType: "title", query: "" });
  }, [user, searchQuizbooks]);

  const handleSearchQuizbooks = useCallback(
    (type: "official" | "all" | "my", searchType: "title" | "category" | "creator", query: string) => {
      void searchQuizbooks({ type, searchType, query });
    },
    [searchQuizbooks]
  );

  const settleMultiQuizResult = useCallback(
    (quizIndex: number, result: "correct" | "skip" | "timeout") => {
      if (quizIndex < 0) return;
      if (multiResolvedQuizIndicesRef.current.has(quizIndex)) return;
      multiResolvedQuizIndicesRef.current.add(quizIndex);

      const quiz = currentQuizzes[quizIndex];
      if (result === "correct") {
        patchPlaySession({
          correctCount: playSessionState.correctCount + 1,
          ...(quiz?.id != null
            ? { solvedQuizIds: mergeUniqueStrings(playSessionState.solvedQuizIds, [String(quiz.id)]) }
            : {}),
        });
        return;
      }

      if (result === "skip") {
        patchPlaySession({ skippedCount: playSessionState.skippedCount + 1 });
        return;
      }

      patchPlaySession({ timeoutCount: playSessionState.timeoutCount + 1 });
    },
    [
      currentQuizzes,
      patchPlaySession,
      playSessionState.correctCount,
      playSessionState.skippedCount,
      playSessionState.solvedQuizIds,
      playSessionState.timeoutCount,
    ]
  );

  const refreshMultiVoteProgress = useCallback(async () => {
    if (playContext?.mode !== "multi" || !playContext.roomId) return;
    try {
      const [skip, hint] = await Promise.all([
        fetchSkipProgress(playContext.roomId),
        fetchHintProgress(playContext.roomId),
      ]);
      const voteTarget = Math.max(skip.target, hint.target);
      patchPlaySession({
        voteTarget,
        skipCount: skip.count,
        hintCount: hint.count,
        skipProgress: voteTarget > 0 ? `${skip.count}/${voteTarget}` : "",
        hintProgress: voteTarget > 0 ? `${hint.count}/${voteTarget}` : "",
      });
    } catch {
    }
  }, [patchPlaySession, playContext?.mode, playContext?.roomId]);

  const stopPlayAudio = useCallback(() => {
    ttsService.stop();
  }, []);

  const handleMultiRealtimeEvent = useMultiRealtimeEventHandler({
    playContext,
    playSessionState,
    playCorrectCount: playSessionState.correctCount,
    currentQuizIndex,
    playTimeLeft,
    currentQuizzes,
    playSkippedCount: playSessionState.skippedCount,
    playSolvedQuizIds: playSessionState.solvedQuizIds,
    playTimeoutCount: playSessionState.timeoutCount,
    playUserUid,
    screen,
    dispatchGameEvent,
    patchPlaySession: (patch) => patchPlaySession(patch),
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
    onConnectionLost: () => {
      stopScheduledTts();
      ttsStartedRef.current = false;
      spokenQuizKeyRef.current = "";
      pendingTtsQuizKeyRef.current = "";
      audioManager.stopBgm();
    },
    stopPlayAudio,
    refreshMultiVoteProgress,
  });

  const {
    startPlay,
    loadPlaySession,
    submitPlayAnswer,
    skipPlayQuiz,
    voteHintForPlay,
    requestSoloHintForPlay,
    nextPlayQuiz,
  } = usePlayFlowActions({
    dbProfile,
    playContext,
    playPhase: playSessionState.phase,
    playEndReason: playSessionState.endReason,
    currentQuiz,
    currentQuizIndex,
    currentQuizzes,
    playCorrectCount: playSessionState.correctCount,
    playSolvedQuizIds: playSessionState.solvedQuizIds,
    playSkippedCount: playSessionState.skippedCount,
    playTimeoutCount: playSessionState.timeoutCount,
    playUserUid,
    playInput,
    playCountdownSeconds,
    playHintRevealed,
    playCanSkip,
    playCanHint,
    multiSubmittingAnswer,
    multiSubmittingSkip,
    multiSubmittingHint,
    multiNextPending,
    playSessionState: {
      skipCount: playSessionState.skipCount,
      hintCount: playSessionState.hintCount,
      voteTarget: playSessionState.voteTarget,
    },
    profileNickname: profile.nickname,
    setPlayContext,
    setPlayInput,
    setPlayResult,
    setPlayLoading,
    setPlayError,
    setScreen,
    setRecommendCount,
    setRecommendSaving,
    setPlayRewardApplied,
    setMultiLeaderboard,
    resetPlaySession,
    loadQuizzes,
    startCountdown,
    moveToNextQuiz,
    patchPlaySession: (patch) => patchPlaySession(patch),
    dispatchGameEvent,
    addInfo,
    stopPlayAudio,
    fetchQuizzesByQuizbookId: async (quizbookId) => {
      const localQuizzes = getLocalQuizzesByQuizbookId(quizbookId);
      if (localQuizzes.length > 0) return localQuizzes;
      return fetchQuizzesByQuizbookId(quizbookId);
    },
    toErrorMessage,
    normalizeAnswer,
    isDailyQuizbookId,
    mergeUniqueStrings,
    buildResultStatRows,
    playCountdownShownRef,
    playCountdownSfxPlayedRef,
    multiGameOverHandledRef,
    multiLastQuizIndexRef,
    multiResolvedQuizIndicesRef,
  });
  const nextPlayQuizRef = useRef(nextPlayQuiz);
  useEffect(() => {
    nextPlayQuizRef.current = nextPlayQuiz;
  }, [nextPlayQuiz]);

  useEffect(() => {
    if (screen !== "result") return;
    if (!playResult || !dbProfile || playRewardApplied) return;

    void (async () => {
      try {
        const nextPlayedQuizbooks =
          playResult.mode === "solo"
            ? mergeUniqueStrings(dbProfile.playedQuizbooks, [playResult.quizbookId])
            : dbProfile.playedQuizbooks;
        const nextEncounteredQuizs = mergeUniqueStrings(dbProfile.encounteredQuizs, playResult.encounteredQuizIds);
        const nextSolvedQuizs = mergeUniqueStrings(dbProfile.solvedQuizs, playResult.solvedQuizIds);
        const nextQuizStats = buildQuizStatsPatch(
          dbProfile.quizStats,
          currentQuizzes,
          playResult.solvedQuizIds,
          playResult.encounteredQuizIds
        );

        await patch({
          coins: dbProfile.coins + playResult.earnedCoins + playResult.dailyBonusCoins,
          playedQuizbooks: nextPlayedQuizbooks,
          encounteredQuizs: nextEncounteredQuizs,
          solvedQuizs: nextSolvedQuizs,
          quizStats: nextQuizStats,
        });
        setPlayRewardApplied(true);
      } catch (error) {
        console.warn("[result] failed to apply reward", error);
      }
    })();
  }, [currentQuizzes, dbProfile, patch, playResult, playRewardApplied, screen]);

  useEffect(() => {
    if (screen !== "result" || playResult?.mode !== "multi" || !playContext?.roomId) {
      setMultiLeaderboard([]);
      return;
    }

    let alive = true;
    const loadLeaderboard = async () => {
      try {
        const scores = await fetchPlayingUsers(playContext.roomId as string);
        if (alive) setMultiLeaderboard(scores);
      } catch {
        if (alive) setMultiLeaderboard([]);
      }
    };

    void loadLeaderboard();
    const timerId = window.setInterval(() => {
      void loadLeaderboard();
    }, 3000);

    return () => {
      alive = false;
      window.clearInterval(timerId);
    };
  }, [playContext?.roomId, playResult?.mode, screen]);

  useEffect(() => {
    if (screen !== "playing" || playContext?.mode !== "multi" || !playContext?.roomId) {
      return;
    }
    let alive = true;
    const loadPlayingScores = async () => {
      try {
        const scores = await fetchPlayingUsers(playContext.roomId as string);
        if (!alive) return;
        dispatchGameEvent({ type: "set_live_scores", scores });
      } catch {
        // ignore polling failures; state_sync fallback exists
      }
    };
    void loadPlayingScores();
    const timerId = window.setInterval(() => {
      void loadPlayingScores();
    }, 3000);
    return () => {
      alive = false;
      window.clearInterval(timerId);
    };
  }, [playContext?.mode, playContext?.roomId, screen]);

  const handlePlayIntroFinished = useCallback(() => {
    if (playContext?.mode === "multi") {
      const roomKey = playContext.roomId ?? "";
      const quizId = currentQuiz?.id ? String(currentQuiz.id) : "";
      const introAckKey = `${roomKey}:${currentQuizIndex}:${quizId}`;
      if (multiIntroAckKeyRef.current === introAckKey) {
        return;
      }
      multiIntroAckKeyRef.current = introAckKey;
      patchPlaySession({
        canSkip: true,
        canHint: true,
        submittingAnswer: false,
        submittingSkip: false,
        submittingHint: false,
        hintRevealed: false,
      });
      dispatchGameEvent({ type: "sync_message", message: "Waiting for other players to finish intro...", nextPending: true });
      dispatchMultiCommand({ type: "quiz_displayed" });
      void refreshMultiVoteProgress();
      return;
    }

    dispatchGameEvent({ type: "reset_votes" });
    dispatchGameEvent({ type: "intro_finished" });
    queueTtsForQuiz(currentQuizIndex);
  }, [
    currentQuiz?.id,
    currentQuizIndex,
    dispatchGameEvent,
    patchPlaySession,
    playContext?.mode,
    playContext?.roomId,
    queueTtsForQuiz,
    refreshMultiVoteProgress,
  ]);

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setScreen("auth");
    setTab("main");
    setPlayContext(null);
    addInfo("로그아웃", "로그아웃 되었습니다.");
  };

  const requestLogout = useCallback(() => {
    setConfirmLogout(true);
  }, []);

  const handleRecommendClick = useCallback(() => {
    setRecommendCount((prev) => Math.min(5, prev + 1));
  }, []);

  const applySoloRecommendation = useCallback(async () => {
    if (!playResult || playResult.mode !== "solo") return;
    if (recommendSaving || recommendCount <= 0) return;
    if (playResult.quizbookId === "all_random_official" || isDailyQuizbookId(playResult.quizbookId)) return;

    setRecommendSaving(true);
    try {
      await withRetry(
        () => incrementQuizbookRecommendedCount(playResult.quizbookId, recommendCount),
        { retries: 1, delayMs: 300 }
      );
    } catch (error) {
      addInfo("추천 반영 실패", toErrorMessage(error));
    } finally {
      setRecommendSaving(false);
      setRecommendCount(0);
    }
  }, [addInfo, playResult, recommendCount, recommendSaving]);

  const handleFinishRecommend = useCallback(async () => {
    if (!playContext || playContext.mode !== "multi") {
      setScreen("result");
      return;
    }
    if (recommendSaving) return;

    const isInfiniteMode = playContext.quizbook.id === "all_random_official";
    if (isInfiniteMode || recommendCount <= 0) {
      setScreen("result");
      return;
    }

    setRecommendSaving(true);
    try {
      await withRetry(
        () => incrementQuizbookRecommendedCount(playContext.quizbook.id, recommendCount),
        { retries: 1, delayMs: 300 }
      );
    } catch (error) {
      addInfo("추천 반영 실패", toErrorMessage(error));
    } finally {
      setRecommendSaving(false);
      setScreen("result");
    }
  }, [addInfo, playContext, recommendCount, recommendSaving]);

  const returnToModeSelect = useCallback(
    (mode?: PlayMode) => {
      ttsService.stop();
      audioManager.stopAllSfx();
      audioManager.stopBgm();
      if (mode === "solo") {
        setTab("solo");
      } else if (mode === "multi") {
        setTab("multi");
      }
      setScreen("app");
      setPlayContext(null);
      resetPlaySession();
    },
    [resetPlaySession]
  );

  const toggleSaved = async (id: string) => {
    if (!dbProfile) {
      addInfo("저장 실패", "프로필이 준비되지 않았습니다.");
      return;
    }
    if (!id) return;
    if (pendingSavedToggleIdsRef.current.has(id)) return;
    pendingSavedToggleIdsRef.current.add(id);
    const prev = dbProfile.savedQuizbooks;
    const next = dbProfile.savedQuizbooks.includes(id)
      ? dbProfile.savedQuizbooks.filter((x) => x !== id)
      : [...dbProfile.savedQuizbooks, id];
    try {
      await withRetry(() => patch({ savedQuizbooks: next }), { retries: 1, delayMs: 300 });
    } catch (error) {
      await patch({ savedQuizbooks: prev });
      addInfo("저장 실패", toErrorMessage(error));
    } finally {
      pendingSavedToggleIdsRef.current.delete(id);
    }
  };

  const deleteMyQuizbookById = async (id: string) => {
    if (!dbProfile) return;
    if (!id) return;
    if (pendingDeleteMyQuizbookIdsRef.current.has(id)) return;
    if (!dbProfile.myQuizbooks.includes(id)) {
      addInfo("퀴즈북 삭제 실패", "내가 만든 퀴즈북만 삭제할 수 있습니다.");
      return;
    }
    const target = dbQuizbooks.find((item) => item.id === id);
    if (target?.isOfficial || id === "all_random_official") {
      addInfo("퀴즈북 삭제 실패", "공식 퀴즈북은 삭제할 수 없습니다.");
      return;
    }

    pendingDeleteMyQuizbookIdsRef.current.add(id);
    const nextMyQuizbooks = dbProfile.myQuizbooks.filter((item) => item !== id);
    const nextSavedQuizbooks = dbProfile.savedQuizbooks.filter((item) => item !== id);
    try {
      await withRetry(() => deleteMyQuizbook(id), { retries: 1, delayMs: 300 });
      await withRetry(
        () => patch({ myQuizbooks: nextMyQuizbooks, savedQuizbooks: nextSavedQuizbooks }),
        { retries: 1, delayMs: 300 }
      );
      await refreshQuizbooks();
      await searchQuizbooks({ type: "all", searchType: "title", query: "" });
      addInfo("퀴즈북", "내 퀴즈북을 삭제했습니다.");
    } catch (error) {
      addInfo("퀴즈북 삭제 실패", toErrorMessage(error));
    } finally {
      pendingDeleteMyQuizbookIdsRef.current.delete(id);
    }
  };

  const createQuizbookFlow = async (input: {
    title: string;
    comment: string;
    tags: string[];
    isPublic: boolean;
    quizzes: DbQuiz[];
  }) => {
    if (!user || !dbProfile) return false;
    const quizbookCost = 1000;
    if (dbProfile.coins < quizbookCost) {
      addInfo("퀴즈북", `코인이 부족합니다. 필요 ${quizbookCost}, 보유 ${dbProfile.coins}`);
      return false;
    }
    setBusy("퀴즈북 생성 중...");
    try {
      let createdId = "";
      const created = await withRetry(
        () =>
          createQuizbook({
            title: input.title,
            uid: user.id,
            userName: dbProfile.nickname,
            tags: input.tags,
            comment: input.comment,
            isPublic: input.isPublic,
            howManyQuizs: input.quizzes.length,
          }),
        { retries: 1, delayMs: 300 }
      );
      createdId = created.id;
      await withRetry(() => createQuizzes({ quizbookId: created.id, quizzes: input.quizzes }), {
        retries: 1,
        delayMs: 300,
      });
      const my = dbProfile.myQuizbooks.includes(created.id) ? dbProfile.myQuizbooks : [created.id, ...dbProfile.myQuizbooks];
      try {
        await withRetry(
          () =>
            patch({
              myQuizbooks: my,
              coins: Math.max(0, dbProfile.coins - quizbookCost),
            }),
          { retries: 1, delayMs: 300 }
        );
      } catch (profileSyncError) {
        addInfo("퀴즈북", `생성은 완료되었지만 내 정보 반영에 실패했습니다. (ID: ${createdId})`);
        addInfo("프로필 동기화 실패", toErrorMessage(profileSyncError));
      }
      await refreshQuizbooks();
      addInfo("퀴즈북", `퀴즈북을 생성했습니다. (${quizbookCost} 코인 차감)`);
      return true;
    } catch (e) {
      addInfo("오류", toErrorMessage(e));
      return false;
    } finally {
      setBusy("");
    }
  };

  const openQuizbookManager = (target: "saved" | "my") => {
    setShowQuizbookSearch(false);
    setShowMakingQuizbook(false);
    if (target === "my") {
      setShowSavedQuizbookScreen(false);
      setShowMyQuizbookScreen(true);
    } else {
      setShowMyQuizbookScreen(false);
      setShowSavedQuizbookScreen(true);
    }
  };

  const openQuizbookSearchOverlay = () => {
    setShowMakingQuizbook(false);
    setShowSavedQuizbookScreen(false);
    setShowMyQuizbookScreen(false);
    setShowQuizbookSearch(true);
  };

  const openMakingQuizbookOverlay = () => {
    setShowQuizbookSearch(false);
    setShowSavedQuizbookScreen(false);
    setShowMyQuizbookScreen(false);
    setShowMakingQuizbook(true);
  };

  const startSoloFromOverlay = (quizbook: Quizbook) => {
    setShowQuizbookSearch(false);
    setShowMakingQuizbook(false);
    setShowSavedQuizbookScreen(false);
    setShowMyQuizbookScreen(false);
    startPlay("solo", quizbook, undefined, undefined, true);
  };

  const claimAchievement = async (achievementId: string) => {
    if (!dbProfile) return;
    const found = achievements.find((x) => x.id === achievementId);
    if (!found || !found.isAchieved || found.isCompleted) return;

    const completed = Array.from(new Set([...dbProfile.achievements.completedAchievements, achievementId]));
    try {
      await withRetry(
        () =>
          patch({
            coins: dbProfile.coins + found.rewardCoins,
            achievements: {
              completedAchievements: completed,
              achievementsProgress: dbProfile.achievements.achievementsProgress,
            },
          }),
        { retries: 1, delayMs: 300 }
      );
      addAchievement(found.id, found.title, found.rewardCoins);
    } catch (error) {
      addInfo("업적 수령 실패", toErrorMessage(error));
    }
  };

  if (booting) {
    return (
      <div className="web-root">
        <section className="hero-shell">
          <div className="hero-card hero-card-loading">
            <h2>로딩 중...</h2>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={screen === "start" ? "web-root web-root-start" : "web-root"}>
      <ToastLayer />
      {screen === "auth" ? (
        <SignupAndLoginScreen onAuthSuccess={() => setScreen("start")} />
      ) : screen === "start" ? (
        <StartScreen
          onStart={() => {
            window.history.replaceState({ screen: "start" }, "", window.location.href);
            window.history.pushState({ screen: "app" }, "", window.location.href);
            setTab("main");
            setScreen("app");
          }}
        />
      ) : (
        <section className="app-shell">
          <header className="app-topbar">
            <button
              type="button"
              className="app-topbar-brand"
              onClick={() => {
                window.history.replaceState({ screen: "start" }, "", window.location.href);
                setTab("main");
                setScreen("start");
              }}
            >
              <h1>상식퀴즈</h1>
            </button>
            <span className="app-topbar-divider" aria-hidden="true" />
            <div className="app-topbar-marquee" aria-label="상식퀴즈 안내 문구">
              <div
                className="app-topbar-marquee-track"
                style={{
                  animationDelay: marqueeAnimationDelay.current,
                }}
              >
                <span>
                  상식퀴즈에 오신것을 환영합니다. 사람이 살아가면서 적당한 상식이 있어야 더 매력이 있어 보일 수 있는 당연한 사실을 알고 계실겁니다. 그렇다면 이 상식퀴즈를 플레이 하는 것이 당신의 매력을 올릴 수 있는 좋은 기회이겠죠? 우연히 접한 고급상식을 생색낼 기회도 생길겁니다. 퀴즈도 열심히 풀고 풀다보면 신기한 난이도도 나오고 맞히게 된다면 도파민이 터질겁니다. 가장 희귀한 난이도를 맞히게 된다면 아마 특별한 상품이 준비되어있을 지도요? 퀴즈에 질렸다면 당신의 퀴즈북을 만들어서 공유를 해보는건 어떨까요? 당신에 관련된 퀴즈도 좋고 행사용으로도 시험공부용으로도 좋을것같습니다. 가족과 함께, 친구와 함께, 동료와 함께, 연인과 함께 즐기면 재미가 배가 되겠죠? 하하 같이할 사람이 없다고요? 아쉽지만 그건 어쩔 수 없습니다. 그래도 혼자하기가 마련되어 있으니 걱정마세요. 그렇다면 모두와? 함께 하하호호 하는 그날까지 상.식.퀴.즈
                </span>
                <span aria-hidden="true">
                  상식퀴즈에 오신것을 환영합니다. 사람이 살아가면서 적당한 상식이 있어야 더 매력이 있어 보일 수 있는 당연한 사실을 알고 계실겁니다. 그렇다면 이 상식퀴즈를 플레이 하는 것이 당신의 매력을 올릴 수 있는 좋은 기회이겠죠? 우연히 접한 고급상식을 생색낼 기회도 생길겁니다. 퀴즈도 열심히 풀고 풀다보면 신기한 난이도도 나오고 맞히게 된다면 도파민이 터질겁니다. 가장 희귀한 난이도를 맞히게 된다면 아마 특별한 상품이 준비되어있을 지도요? 퀴즈에 질렸다면 당신의 퀴즈북을 만들어서 공유를 해보는건 어떨까요? 당신에 관련된 퀴즈도 좋고 행사용으로도 시험공부용으로도 좋을것같습니다. 가족과 함께, 친구와 함께, 동료와 함께, 연인과 함께 즐기면 재미가 배가 되겠죠? 하하 같이할 사람이 없다고요? 아쉽지만 그건 어쩔 수 없습니다. 그래도 혼자하기가 마련되어 있으니 걱정마세요. 그렇다면 모두와? 함께 하하호호 하는 그날까지 상.식.퀴.즈
                </span>
              </div>
            </div>
          </header>

          <div className="app-body">
            <aside className="side-nav">
              <NavButton active={tab === "main"} onClick={() => setTab("main")} label="홈" disabled={isPlayOverlayOpen} />
              <NavButton active={tab === "solo"} onClick={() => setTab("solo")} label="혼자하기" disabled={isPlayOverlayOpen} />
              <NavButton active={tab === "multi"} onClick={() => setTab("multi")} label="같이하기" disabled={isPlayOverlayOpen} />
              <NavButton active={tab === "quizbook"} onClick={() => setTab("quizbook")} label="퀴즈북" disabled={isPlayOverlayOpen} />
              <NavButton active={tab === "profile"} onClick={() => setTab("profile")} label={`프로필${claimableCount > 0 ? ` (${claimableCount})` : ""}`} disabled={isPlayOverlayOpen} />
              <button className="danger-button" onClick={requestLogout} disabled={isPlayOverlayOpen}>로그아웃</button>
            </aside>

            <main className="content-area">
              {tab === "main" && <MainTabScreen profile={profile} onOpenIntroduce={() => setScreen("introduce")} onStartDaily={(q) => startPlay("solo", q, undefined, undefined, true)} />}
              {tab === "solo" && <SoloTabScreen loading={quizbooksLoading} savedQuizbooks={savedQuizbooks} defaultQuizbook={defaultQuizbook} onStartQuiz={(q) => startPlay("solo", q, undefined, undefined, true)} />}
              {tab === "multi" && (
                <MultiTabScreen
                  profile={profile}
                  savedQuizbooks={savedQuizbooks}
                  onRealtimeEvent={handleMultiRealtimeEvent}
                  onStartMulti={startPlay}
                />
              )}
              {tab === "quizbook" && (
                <QuizbookTabScreen
                  profile={profile}
                  quizbooks={searchedQuizbooks.map(toUiQuizbook)}
                  allQuizbooks={quizbooks}
                  loading={searchLoading}
                  loadingMore={searchLoadingMore}
                  hasMore={searchHasMore}
                  searchError={searchError}
                  savedIds={savedIds}
                  myQuizbookIds={dbProfile?.myQuizbooks ?? []}
                  busy={busy}
                  onSearch={handleSearchQuizbooks}
                  onLoadMore={() => void loadMoreQuizbooks()}
                  onRefreshSearch={() => void refreshSearchQuizbooks()}
                  onAddById={async (id) => {
                    const found = await fetchQuizbookByIdForSearch(id);
                    return found ? toUiQuizbook(found) : null;
                  }}
                  onStartQuiz={(q) => startPlay("solo", q, undefined, undefined, true)}
                  onToggleSaved={(id) => void toggleSaved(id)}
                  onDeleteMyQuizbook={deleteMyQuizbookById}
                  onOpenQuizbookManager={openQuizbookManager}
                  onOpenQuizbookSearch={openQuizbookSearchOverlay}
                  onOpenMakingQuizbook={openMakingQuizbookOverlay}
                  onCreate={createQuizbookFlow}
                  forcedType={quizbookForcedType}
                  onForcedTypeConsumed={() => setQuizbookForcedType(undefined)}
                  mode="main"
                />
              )}
              {tab === "profile" && (
                <ProfileTabScreen
                  profile={profile}
                  profileStats={{
                    savedCount: dbProfile?.savedQuizbooks.length ?? 0,
                    playedCount: dbProfile?.playedQuizbooks.length ?? 0,
                    solvedCount: dbProfile?.solvedQuizs.length ?? 0,
                    createdCount: dbProfile?.myQuizbooks.length ?? 0,
                  }}
                  quizStats={dbProfile?.quizStats}
                  totalAchievedCount={dbProfile?.achievements.completedAchievements.length ?? 0}
                  notifications={notifications}
                  unreadNotificationCount={unreadCount}
                  onMarkNotificationRead={markAsRead}
                  onMarkAllNotificationsRead={markAllAsRead}
                  achievements={achievements}
                  achTab={achTab}
                  claimableCount={claimableCount}
                  achievementLoading={achievementsLoading}
                  achievementError={achievementsError}
                  onRefreshAchievements={() => void refreshAchievements()}
                  onOpenQuizbookManager={openQuizbookManager}
                  onOpenMyInfo={() => setShowMyInfo(true)}
                  onOpenSettings={() => setShowSettings(true)}
                  onOpenAchievements={() => setShowAchievements(true)}
                  onChangeAchTab={setAchTab}
                  onClaim={claimAchievement}
                  onCoinPurchased={async (coins) => {
                    if (!dbProfile || coins <= 0) return;
                    const prevCoins = dbProfile.coins;
                    try {
                      await withRetry(() => patch({ coins: prevCoins + coins }), { retries: 1, delayMs: 300 });
                      addInfo("코인 충전", `${coins} 코인을 충전했습니다.`);
                    } catch (error) {
                      await patch({ coins: prevCoins });
                      addInfo("코인 충전 실패", toErrorMessage(error));
                    }
                  }}
                />
              )}
            </main>
          </div>
        </section>
      )}

      {screen === "introduce" && (
        <div className="screen-overlay" onClick={() => setScreen("app")}>
          <IntroduceScreen onBack={() => setScreen("app")} userDifficultyStats={dbProfile?.quizStats?.difficulty ?? {}} />
        </div>
      )}
      {screen === "quiz-intro" && (
        <div className="screen-overlay">
          <QuizIntroScreen
            context={playContext}
            loading={playLoading}
            error={playError}
            syncMessage={playContext?.mode === "multi" ? multiSyncMessage : ""}
            onStart={() => void loadPlaySession()}
            onCancel={() => returnToModeSelect(playContext?.mode)}
          />
        </div>
      )}
      {screen === "playing" && (
        <div className="screen-overlay gameplay-overlay">
          <PlayingScreen
            phase={playSessionState.phase}
            context={playContext}
            quiz={currentQuiz}
            index={currentQuizIndex}
            total={
              playContext?.mode === "multi"
                ? Math.max(
                    Number(playSessionState.totalQuizzes ?? 0),
                    Number(playContext?.quizbook?.questionCount ?? 0),
                    currentQuizzes.length
                  )
                : currentQuizzes.length
            }
            remainingTime={playSessionState.timeLeft}
            countdown={playSessionState.countdownSeconds}
            voteInfo={
              playContext?.mode === "multi"
                ? {
                    skipCount: playSessionState.skipCount,
                    hintCount: playSessionState.hintCount,
                    voteTarget: playSessionState.voteTarget,
                    skipProgress: playSessionState.skipProgress,
                    hintProgress: playSessionState.hintProgress,
                  }
                : undefined
            }
            syncInfo={
              playContext?.mode === "multi" && multiSyncMessage
                ? { message: multiSyncMessage, readyCount: multiReadyCount, totalMembers: multiTotalMembers }
                : undefined
            }
            liveScores={playContext?.mode === "multi" ? multiLiveScores : undefined}
            currentUserName={playContext?.mode === "multi" ? profile.nickname : undefined}
            hintVisible={playHintRevealed}
            revealedAnswers={playSessionState.revealedAnswers}
            externalCorrect={playSessionState.externalCorrect}
            input={playInput}
            chatMessages={playSessionState.chatMessages}
            onInputChange={setPlayInput}
            onSubmit={submitPlayAnswer}
            submitDisabled={playContext?.mode === "multi" ? (playSessionState.phase === "showAnswer" ? false : multiSubmitLocked) : false}
            onSkip={skipPlayQuiz}
            onHintVote={playContext?.mode === "multi" ? voteHintForPlay : requestSoloHintForPlay}
            canSkipVote={playContext?.mode === "multi" ? playCanSkip && !multiSubmittingSkip : playCanSkip}
            skipActionLabel={"스킵하기"}
            canHintVote={playContext?.mode === "multi" ? playCanHint && !multiSubmittingHint : playCanHint}
            hintActionLabel={playContext?.mode === "multi" ? "빠른힌트" : "빠른힌트"}
            onNext={nextPlayQuiz}
            showNextButton={playContext?.mode !== "multi"}
            soloStats={playContext?.mode === "solo" ? { correct: playSessionState.correctCount + (playSessionState.phase === "showAnswer" && playSessionState.endReason === "correct" ? 1 : 0) } : undefined}
            nextDisabled={
              playContext?.mode === "multi"
                ? multiNextPending || !Boolean(playContext.isHost)
                : false
            }
            nextLabel={
              playContext?.mode === "multi"
                ? playContext.isHost
                  ? (multiNextPending ? "동기화 중..." : "다음 문제 요청")
                  : "방장 진행 대기"
                : "다음 문제"
            }
            onIntroFinished={handlePlayIntroFinished}
            onExit={() => setConfirmExitPlaying(true)}
            allowChatDuringFeedback={true}
          />
        </div>
      )}
      {screen === "recommend" && (
        <div className="screen-overlay">
          <QuizbookRecommendStage
            quizbookTitle={playContext?.quizbook.title ?? "퀴즈북"}
            recommendCount={recommendCount}
            maxRecommendCount={5}
            loading={recommendSaving}
            onRecommend={handleRecommendClick}
            onComplete={() => void handleFinishRecommend()}
          />
        </div>
      )}
      {screen === "result" && (
        <div className="screen-overlay">
          <ResultScreen
            result={playResult}
            leaderboard={multiLeaderboard}
            onRetry={() => {
              void (async () => {
                if (!playContext) return;
                if (playResult?.mode === "solo") {
                  await applySoloRecommendation();
                }
                if (playContext.mode === "multi") {
                  setPlayInput("");
                  patchPlaySession({ chatMessages: [] });
                  dispatchGameEvent({ type: "sync_message", message: "현재 방 상태를 다시 동기화합니다...", nextPending: true });
                  patchPlaySession({ revealedAnswers: [], externalCorrect: false });
                  dispatchMultiCommand({ type: "request_state_sync" });
                  setScreen("playing");
                  return;
                }
                setScreen("quiz-intro");
              })();
            }}
            onExit={() => {
              void (async () => {
                if (playResult?.mode === "solo") {
                  await applySoloRecommendation();
                }
                if (playContext?.mode === "multi" && playContext.roomId) {
                  dispatchMultiCommand({ type: "go_to_result" });
                }
                returnToModeSelect(playContext?.mode);
              })();
            }}
            showRetry={false}
            recommendEnabled={
              playResult?.mode === "solo" &&
              playResult.quizbookId !== "all_random_official" &&
              !isDailyQuizbookId(playResult.quizbookId)
            }
            recommendCount={recommendCount}
            maxRecommendCount={5}
            recommendLoading={recommendSaving}
            onRecommend={handleRecommendClick}
          />
        </div>
      )}

      {showMyInfo && (
        <MyInfoDialog
          profile={{ id: profile.id, email: profile.email, nickname: profile.nickname, isMember: profile.isMember, joinedAt: profile.joinedAt }}
          onClose={() => setShowMyInfo(false)}
          onLogout={requestLogout}
          onSave={async (nickname) => {
            await patch({ nickname });
            addInfo("프로필", "닉네임이 변경되었습니다.");
          }}
        />
      )}

      {confirmExitPlaying && (
        <ConfirmDialog
          title="게임 종료"
          description="진행 중인 게임을 종료할까요?"
          confirmLabel="종료"
          onCancel={() => setConfirmExitPlaying(false)}
          onConfirm={() => {
            void (async () => {
              setConfirmExitPlaying(false);
              audioManager.stopAllSfx();
              audioManager.stopBgm();
              ttsService.stop();
              if (playContext?.mode === "multi" && playContext.roomId) {
                window.dispatchEvent(new CustomEvent("kqa-multi-ui", { detail: { action: "leave_room" } }));
                try {
                  await leaveRoom(playContext.roomId, playUserUid);
                } catch {
                  // Ignore leave API failure and move user out immediately.
                }
              }
              returnToModeSelect(playContext?.mode);
            })();
          }}
        />
      )}

      {confirmLogout && (
        <ConfirmDialog
          title="로그아웃"
          description="정말 로그아웃 하시겠습니까?"
          confirmLabel="로그아웃"
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            setConfirmLogout(false);
            void handleLogout();
          }}
        />
      )}

      {showSettings && (
        <div className="screen-overlay" onClick={() => setShowSettings(false)}>
          <SettingsScreen onBack={() => setShowSettings(false)} />
        </div>
      )}
      {showAchievements && (
        <div className="screen-overlay" onClick={() => setShowAchievements(false)}>
          <AchievementScreen
            achievements={achievements}
            achTab={achTab}
            claimableCount={claimableCount}
            achievementLoading={achievementsLoading}
            achievementError={achievementsError}
            onBack={() => setShowAchievements(false)}
            onChangeAchTab={setAchTab}
            onClaim={claimAchievement}
            onRefreshAchievements={() => void refreshAchievements()}
          />
        </div>
      )}
      {showQuizbookSearch && (
        <div className="screen-overlay">
          <QuizbookSearchScreen
            profile={profile}
            quizbooks={searchedQuizbooks.map(toUiQuizbook)}
            allQuizbooks={quizbooks}
            loading={searchLoading}
            loadingMore={searchLoadingMore}
            hasMore={searchHasMore}
            searchError={searchError}
            savedIds={savedIds}
            myQuizbookIds={dbProfile?.myQuizbooks ?? []}
            busy={busy}
            onSearch={handleSearchQuizbooks}
            onLoadMore={() => void loadMoreQuizbooks()}
            onRefreshSearch={() => void refreshSearchQuizbooks()}
            onAddById={async (id) => {
              const found = await fetchQuizbookByIdForSearch(id);
              return found ? toUiQuizbook(found) : null;
            }}
            onStartQuiz={startSoloFromOverlay}
            onToggleSaved={(id) => void toggleSaved(id)}
            onDeleteMyQuizbook={deleteMyQuizbookById}
            onOpenQuizbookManager={openQuizbookManager}
            onCloseSearch={() => setShowQuizbookSearch(false)}
            onCreate={createQuizbookFlow}
            forcedType={quizbookForcedType}
            onForcedTypeConsumed={() => setQuizbookForcedType(undefined)}
          />
        </div>
      )}
      {showMakingQuizbook && (
        <div className="screen-overlay screen-overlay-centered">
          <MakingQuizbookScreen
            profile={profile}
            quizbooks={searchedQuizbooks.map(toUiQuizbook)}
            allQuizbooks={quizbooks}
            loading={searchLoading}
            loadingMore={searchLoadingMore}
            hasMore={searchHasMore}
            searchError={searchError}
            savedIds={savedIds}
            myQuizbookIds={dbProfile?.myQuizbooks ?? []}
            busy={busy}
            onSearch={handleSearchQuizbooks}
            onLoadMore={() => void loadMoreQuizbooks()}
            onRefreshSearch={() => void refreshSearchQuizbooks()}
            onAddById={async (id) => {
              const found = await fetchQuizbookByIdForSearch(id);
              return found ? toUiQuizbook(found) : null;
            }}
            onStartQuiz={startSoloFromOverlay}
            onToggleSaved={(id) => void toggleSaved(id)}
            onDeleteMyQuizbook={deleteMyQuizbookById}
            onOpenQuizbookManager={openQuizbookManager}
            onCloseSearch={() => setShowMakingQuizbook(false)}
            onCreate={createQuizbookFlow}
            forcedType={quizbookForcedType}
            onForcedTypeConsumed={() => setQuizbookForcedType(undefined)}
          />
        </div>
      )}

      {showSavedQuizbookScreen && (
        <div className="screen-overlay" onClick={() => setShowSavedQuizbookScreen(false)}>
          <MySavedQuizbookScreen
            quizbooks={savedQuizbooks}
            onClose={() => setShowSavedQuizbookScreen(false)}
            onStartQuiz={(quizbook) => {
              startSoloFromOverlay(quizbook);
            }}
            onRemoveSaved={(id) => void toggleSaved(id)}
          />
        </div>
      )}
      {showMyQuizbookScreen && (
        <div className="screen-overlay" onClick={() => setShowMyQuizbookScreen(false)}>
          <MyQuizbookScreen
            quizbooks={myQuizbooks}
            onClose={() => setShowMyQuizbookScreen(false)}
            onStartQuiz={(quizbook) => {
              startSoloFromOverlay(quizbook);
            }}
            onDeleteQuizbook={(id) => void deleteMyQuizbookById(id)}
          />
        </div>
      )}
    </div>
  );
}


