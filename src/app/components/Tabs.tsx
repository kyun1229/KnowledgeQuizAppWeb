import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "../../lib/api/httpClient";
import type { AppNotification } from "../../lib/models/appNotification";
import type { Quiz as DbQuiz } from "../../lib/models/quiz";
import type { QuizStats } from "../../lib/models/userProfile";
import { toKoreanCategoryLabel } from "../../lib/constants/categoryLabels";
import { useMainTabData } from "../../lib/providers/mainTabProvider";
import {
  createRoom,
  fetchWaitingUsers,
  joinRoom,
  leaveRoom,
  normalizeRoomCode,
  type RoomSession,
} from "../../lib/api/roomApi";
import { wsBaseUrl } from "../../lib/config/env";
import { getAccessToken } from "../../lib/auth/sessionAuth";
import { useNotifications } from "../../lib/state/notificationContext";
import { deleteQuizbookDraft, hasQuizbookDraft, loadQuizbookDraft, saveQuizbookDraft } from "../../lib/services/draftService";
import { ttsService } from "../../lib/function/ttsService";
import { withRetry } from "../../lib/utils/retry";
import { RealtimeClient } from "../../lib/ws/realtimeClient";
import { ConfirmDialog } from "./CommonScreens";
import { AnnouncementCard, type AnnouncementCardItem } from "./AnnouncementCard";
import { AnnouncementDialog } from "./AnnouncementDialog";
import { ChatMessages, type ChatMessage } from "./ChatMessages";
import { CoinPurchaseDialog } from "./CoinPurchaseDialog";
import { QuizbookList } from "./QuizbookList";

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

type UserProfile = {
  id: string;
  isMember: boolean;
  nickname: string;
  coins: number;
};

type PlayMode = "solo" | "multi";

type CreateQuizItem = {
  answer: string;
  hint: string;
  explanation: string;
  category: string;
  difficulty: string;
  detailCategory: string;
  playTime: number;
};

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

const CREATE_CATEGORY_OPTIONS = [
  "literature",
  "language",
  "society",
  "economy",
  "history",
  "science",
  "math",
  "computer",
  "engineering",
  "medicine",
  "agriculture",
  "sports",
  "art",
  "music",
  "fashionBeauty",
  "game",
  "cartoon",
  "drama",
  "film",
  "broadcasting",
  "world",
  "food",
  "anniversaryEvent",
  "knowledge",
  "idioms",
  "nonSense",
] as const;

const CREATE_DIFFICULTY_OPTIONS = [
  { value: "normal", label: "보통" },
  { value: "expert", label: "고급" },
  { value: "master", label: "마스터" },
  { value: "legend", label: "전설" },
  { value: "mythic", label: "신화" },
  { value: "omega", label: "오메가" },
] as const;

const CREATE_TIPS: Record<string, string[]> = {
  정답: [
    "복수정답이 가능하며 , 로 구분하여 사용합니다.",
    "한글과 외래어 모두 정답인 경우 둘 다 표기하는 것이 좋습니다. ex) NFT,대체불가능토큰",
    "외래어 표기의 경우 표준발음을 따르지만 애매하다면 센스껏 추가합시다. ex) 슈림프피자,쉬림프피자",
    "모든 공백은 제거되어 처리됩니다.",
  ],
  힌트: [
    "힌트는 자유형식입니다.",
    "공식팀은 기본적으로 초성으로 힌트를 만듭니다.",
    "초성표기의 경우 답이 외래어라면 센스껏 추가합시다. ex) apple > ㅇㅍ, usb > ㅇㅇㅅㅂ",
  ],
  설명: [
    "TTS를 직접 재생하여 어색한 부분을 찾으면 좋습니다.",
    ", 을 추가하여 한박자 쉬고 갈 수 있습니다.",
    "알파벳과 숫자의 경우 센스껏! ex) 1919 > 일구일구, FIFA > 피파 또는 에프아이에프에이",
  ],
  "세부 카테고리": [
    "카테고리 안에서도 특정한 카테고리를 내고 싶을 때 사용합니다. ex) 영화 < 해리포터",
    "센스껏 사용합니다.",
  ],
  난이도: [
    "보통 - 기본상식",
    "고급 - 상식에 자신이 있다면 알만함",
    "마스터 - 해당 분야에 있다면 알만함",
    "전설 - 인생에서 한 두 번쯤 들을 수 있음",
    "신화 - 인생에서 한번도 못 들을 것 같음",
    "오메가 - ???",
  ],
};

function makeEmptyCreateQuiz(): CreateQuizItem {
  return {
    answer: "",
    hint: "",
    explanation: "",
    category: "knowledge",
    difficulty: "normal",
    detailCategory: "",
    playTime: 60,
  };
}

function CreateTipDialog({
  label,
  tips,
  onClose,
}: {
  label: string;
  tips: string[];
  onClose: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);

  const closeWithAnimation = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => onClose(), 180);
  };

  return (
    <div className={isClosing ? "modal-backdrop is-closing" : "modal-backdrop"} onClick={closeWithAnimation}>
      <div className={isClosing ? "modal-card dialog-card create-tip-dialog is-closing" : "modal-card dialog-card create-tip-dialog"} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header create-tip-header">
          <div className="create-tip-title">
            <span className="create-tip-bulb" aria-hidden="true">?</span>
            <h3>{label} 작성 팁</h3>
          </div>
        </div>
        <div className="modal-content dialog-body create-tip-body">
          {tips.map((tip, index) => (
            <div key={`${label}-tip-${index}`} className="create-tip-item">
              <span className="create-tip-index">{index + 1}</span>
              <p>{tip}</p>
            </div>
          ))}
        </div>
        <div className="dialog-actions">
          <button className="primary-button" onClick={closeWithAnimation}>확인</button>
        </div>
      </div>
    </div>
  );
}

const DIFFICULTY_LABELS: Record<string, string> = {
  normal: "일반",
  expert: "전문가",
  master: "마스터",
  legend: "전설",
  mythic: "신화",
  omega: "오메가",
};

const DIFFICULTY_ORDER = ["normal", "expert", "master", "legend", "mythic", "omega"] as const;
const LOCKED_DIFFICULTIES = new Set(["legend", "mythic", "omega"]);
const DIFFICULTY_COLORS: Record<string, string> = {
  normal: "#10B981",
  expert: "#3B82F6",
  master: "#8B5CF6",
  legend: "#F59E0B",
  mythic: "#EF4444",
  omega: "#18181B",
};

const CATEGORY_LABELS: Record<string, string> = {
  literature: "문학",
  language: "언어",
  society: "사회",
  history: "역사",
  science: "과학",
  math: "수학",
  computer: "컴퓨터",
  engineering: "공학",
  medicine: "의학",
  agriculture: "농업",
  sports: "스포츠",
  art: "예술",
  music: "음악",
  fashionBeauty: "패션/뷰티",
  game: "게임",
  cartoon: "만화",
  drama: "드라마",
  film: "영화",
  broadcasting: "방송",
  world: "세계",
  food: "음식",
  anniversaryEvent: "기념일/행사",
  knowledge: "상식",
  nonSense: "넌센스",
  idioms: "관용표현",
};

const CATEGORY_ORDER = [
  "literature",
  "language",
  "society",
  "history",
  "science",
  "math",
  "computer",
  "engineering",
  "medicine",
  "agriculture",
  "sports",
  "art",
  "music",
  "fashionBeauty",
  "game",
  "cartoon",
  "drama",
  "film",
  "broadcasting",
  "world",
  "food",
  "anniversaryEvent",
  "knowledge",
  "nonSense",
  "idioms",
] as const;

function toErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "요청 처리 중 오류가 발생했습니다.";
}

function getOrCreateUserUid(): string {
  const key = "kqa-user-uid";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(key, created);
  return created;
}

function formatCompactCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M+`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K+`;
  return `${value}`;
}

function getSoloQuizbookColor(quizbook: Quizbook): string {
  if (quizbook.official) return "#3B82F6";
  if (quizbook.certified) return "#8B5CF6";
  const tag = String(quizbook.tags?.[0] ?? quizbook.category ?? "").toLowerCase();
  if (tag.includes("과학") || tag.includes("science")) return "#74B9FF";
  if (tag.includes("역사") || tag.includes("history")) return "#FAB1A0";
  if (tag.includes("문학") || tag.includes("literature")) return "#A29BFE";
  if (tag.includes("수학") || tag.includes("math")) return "#55EFC4";
  if (tag.includes("예술") || tag.includes("art")) return "#FD79A8";
  if (tag.includes("스포츠") || tag.includes("sports")) return "#FFBE76";
  return "#10B981";
}

export function MainTab({
  profile,
  onStartDaily,
  onOpenIntroduce,
}: {
  profile: UserProfile;
  onStartDaily: (q: Quizbook) => void;
  onOpenIntroduce: () => void;
}) {
  const { stats, announcements, dailyQuizbook, hasPlayedToday, loading } = useMainTabData(profile.id);
  const { addInfo } = useNotifications();
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementCardItem | null>(null);
  const [confirmDailyStart, setConfirmDailyStart] = useState<Quizbook | null>(null);
  const [announcementTrackIndex, setAnnouncementTrackIndex] = useState(announcements.length > 1 ? 1 : 0);
  const [announcementTransitionEnabled, setAnnouncementTransitionEnabled] = useState(true);
  const [announcementPointerActive, setAnnouncementPointerActive] = useState(false);
  const [announcementDragOffsetPx, setAnnouncementDragOffsetPx] = useState(0);
  const [suppressAnnouncementClick, setSuppressAnnouncementClick] = useState(false);
  const announcementViewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartXRef = useRef<number | null>(null);
  const dragDeltaXRef = useRef(0);
  const dragMovedRef = useRef(false);
  const autoScrollTimerRef = useRef<number | null>(null);
  const AUTO_SCROLL_MS = 4000; // Flutter main_tab.dart: Timer.periodic(Duration(seconds: 4))
  const ANNOUNCEMENT_DRAG_THRESHOLD_PX = 14;
  const ANNOUNCEMENT_SWIPE_THRESHOLD_PX = 48;
  const today = new Date();
  const todayLabel = `${today.getMonth() + 1}월 ${today.getDate()}일`;
  const dailySubtitle =
    dailyQuizbook != null
      ? `${dailyQuizbook.questionCount}문항 · ${dailyQuizbook.comment || "오늘의 퀴즈에 도전해보세요!"}`
      : "매일 새로운 퀴즈에 도전해보세요!";

  const hasAnnouncementLoop = announcements.length > 1;
  const announcementSlides = hasAnnouncementLoop
    ? [announcements[announcements.length - 1], ...announcements, announcements[0]]
    : announcements;
  const announcementIndex = hasAnnouncementLoop
    ? (announcementTrackIndex - 1 + announcements.length) % announcements.length
    : 0;

  const clearAutoScrollTimer = useCallback(() => {
    if (autoScrollTimerRef.current != null) {
      window.clearTimeout(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }
  }, []);

  const goToAnnouncementNext = useCallback(() => {
    if (!hasAnnouncementLoop) return;
    setAnnouncementTransitionEnabled(true);
    setAnnouncementTrackIndex((prev) => prev + 1);
  }, [hasAnnouncementLoop]);

  const goToAnnouncementPrev = useCallback(() => {
    if (!hasAnnouncementLoop) return;
    setAnnouncementTransitionEnabled(true);
    setAnnouncementTrackIndex((prev) => prev - 1);
  }, [hasAnnouncementLoop]);

  const restartAutoScrollTimer = useCallback(() => {
    clearAutoScrollTimer();
    if (!hasAnnouncementLoop) return;
    autoScrollTimerRef.current = window.setTimeout(() => {
      goToAnnouncementNext();
    }, AUTO_SCROLL_MS);
  }, [clearAutoScrollTimer, goToAnnouncementNext, hasAnnouncementLoop]);

  useEffect(() => {
    setAnnouncementTransitionEnabled(true);
    setAnnouncementTrackIndex(announcements.length > 1 ? 1 : 0);
  }, [announcements.length]);

  useEffect(() => {
    restartAutoScrollTimer();
    return clearAutoScrollTimer;
  }, [announcementTrackIndex, clearAutoScrollTimer, restartAutoScrollTimer]);

  const endAnnouncementDrag = (event?: React.PointerEvent<HTMLDivElement>) => {
    const startX = dragStartXRef.current;
    if (startX == null) return;
    const delta = dragDeltaXRef.current;
    const moved = Math.abs(delta) > ANNOUNCEMENT_DRAG_THRESHOLD_PX;
    setAnnouncementTransitionEnabled(true);
    setAnnouncementPointerActive(false);
    setAnnouncementDragOffsetPx(0);
    if (Math.abs(delta) > ANNOUNCEMENT_SWIPE_THRESHOLD_PX && hasAnnouncementLoop) {
      if (delta < 0) {
        goToAnnouncementNext();
      } else {
        goToAnnouncementPrev();
      }
    }
    if (moved) {
      setSuppressAnnouncementClick(true);
      window.setTimeout(() => setSuppressAnnouncementClick(false), 80);
    }
    dragStartXRef.current = null;
    dragDeltaXRef.current = 0;
    dragMovedRef.current = false;
    restartAutoScrollTimer();
  };

  return (
    <>
      <div className="main-tab-layout">
        <section className="card announcement-stage">
          <div className="announcement-stage-head">
            <h3>📢 공지사항</h3>
            {announcements.length > 1 && (
              <p>
                {announcementIndex + 1} / {announcements.length}
              </p>
            )}
          </div>
          {announcements.length === 0 && <p>공지사항이 없습니다.</p>}
          {announcements.length > 0 && (
            <>
              <div
                ref={announcementViewportRef}
                className="announcement-viewport"
                onPointerDown={(event) => {
                  clearAutoScrollTimer();
                  setAnnouncementTransitionEnabled(true);
                  dragStartXRef.current = event.clientX;
                  dragDeltaXRef.current = 0;
                  dragMovedRef.current = false;
                  setAnnouncementDragOffsetPx(0);
                  setAnnouncementPointerActive(true);
                }}
                onPointerMove={(event) => {
                  if (dragStartXRef.current == null) return;
                  dragDeltaXRef.current = event.clientX - dragStartXRef.current;
                  setAnnouncementDragOffsetPx(dragDeltaXRef.current);
                  if (Math.abs(dragDeltaXRef.current) > ANNOUNCEMENT_DRAG_THRESHOLD_PX) {
                    dragMovedRef.current = true;
                  }
                }}
                onPointerUp={endAnnouncementDrag}
                onPointerCancel={endAnnouncementDrag}
                onPointerLeave={endAnnouncementDrag}
              >
                <div
                  className="announcement-track"
                  style={{
                    transform: `translateX(calc(-${announcementTrackIndex * 100}% + ${announcementDragOffsetPx}px))`,
                    transition: announcementPointerActive || !announcementTransitionEnabled ? "none" : "transform 300ms ease",
                  }}
                  onTransitionEnd={() => {
                    if (!hasAnnouncementLoop) return;
                    if (announcementTrackIndex === announcements.length + 1) {
                      setAnnouncementTransitionEnabled(false);
                      setAnnouncementTrackIndex(1);
                      return;
                    }
                    if (announcementTrackIndex === 0) {
                      setAnnouncementTransitionEnabled(false);
                      setAnnouncementTrackIndex(announcements.length);
                    }
                  }}
                >
                  {announcementSlides.map((item) => (
                    <div key={`announcement-slide-${item.id}`} className="announcement-slide">
                      <AnnouncementCard
                        announcement={{
                          id: item.id,
                          title: item.title,
                          subtitle: item.subtitle,
                          content: item.content,
                          type: item.type,
                          style: item.style,
                          imageUrl: item.imageUrl,
                          createdAt: item.createdAt,
                        }}
                        onOpen={setSelectedAnnouncement}
                        disableOpen={suppressAnnouncementClick}
                      />
                    </div>
                  ))}
                </div>
              </div>
              {announcements.length > 1 && (
                <div className="announcement-pagination">
                  {announcements.map((item, idx) => (
                    <button
                      key={`announcement-dot-${item.id}`}
                      className={idx === announcementIndex ? "announcement-dot active" : "announcement-dot"}
                      onClick={() => {
                        setAnnouncementTransitionEnabled(true);
                        setAnnouncementTrackIndex(idx + 1);
                        restartAutoScrollTimer();
                      }}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        <div className="tab-grid main-tab-grid">
          <section className="card main-feature-stage">
            <div className="main-feature-stage-head">
              <h3>✨ 오늘의 퀴즈북</h3>
            </div>
            <div className="main-feature-stage-body">
              <section className="daily-quiz-card">
                <div className="daily-quiz-top">
                  <span className="daily-quiz-badge">TODAY • {todayLabel}</span>
                  <span className="daily-quiz-coin" aria-hidden>
                    <span>$</span>
                  </span>
                </div>
                <strong className="daily-quiz-title">{loading ? "로딩 중..." : dailyQuizbook?.title || "오늘의 퀴즈북"}</strong>
                <p className="daily-quiz-description">{dailySubtitle}</p>
                <button
                  className={hasPlayedToday ? "daily-quiz-start daily-quiz-start done" : "daily-quiz-start"}
                  disabled={loading}
                  onClick={() => {
                    if (!dailyQuizbook) {
                      addInfo("알림", "오늘의 퀴즈북이 아직 준비되지 않았습니다.\n조금만 기다려주세요!");
                      return;
                    }
                    if (hasPlayedToday) {
                      addInfo("플레이 완료", "오늘의 퀴즈북은 이미 플레이하셨습니다.\n내일 새로운 퀴즈북으로 도전해주세요!");
                      return;
                    }
                    setConfirmDailyStart({
                      id: dailyQuizbook.id,
                      title: dailyQuizbook.title,
                      category: "오늘의 퀴즈",
                      difficulty: "혼합",
                      questionCount: dailyQuizbook.questionCount,
                      official: true,
                    });
                  }}
                >
                  {hasPlayedToday ? "✓ 완료!" : "시작하기"}
                </button>
              </section>
            </div>
          </section>

          <section className="card main-feature-stage">
            <div className="main-feature-stage-head">
              <h3>📘 상식퀴즈 소개</h3>
            </div>
            <div className="main-feature-stage-body">
              <button className="knowledge-intro-card" onClick={onOpenIntroduce}>
                <span className="knowledge-intro-bg-icon knowledge-intro-bg-icon--quiz">❓</span>
                <span className="knowledge-intro-bg-icon knowledge-intro-bg-icon--bulb">💡</span>
                <div className="knowledge-intro-header">
                  <span className="knowledge-intro-badge">ℹ️</span>
                  <div className="knowledge-intro-title-wrap">
                    <strong>상식퀴즈 알아보기</strong>
                    <p>통계, 즐기는법, 앱 소개</p>
                  </div>
                  <span className="knowledge-intro-arrow">›</span>
                </div>
                <div className="knowledge-intro-stats">
                  <span>
                    <strong>{loading ? "..." : formatCompactCount(stats.totalQuizzes)}</strong> 퀴즈
                  </span>
                  <span>
                    <strong>{loading ? "..." : formatCompactCount(stats.totalQuizbooks)}</strong> 퀴즈북
                  </span>
                  <span>
                    <strong>{loading ? "..." : formatCompactCount(stats.totalUsers)}</strong> 회원
                  </span>
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>
      {selectedAnnouncement && (
        <AnnouncementDialog
          announcement={selectedAnnouncement}
          onClose={() => setSelectedAnnouncement(null)}
        />
      )}
      {confirmDailyStart && (
        <ConfirmDialog
          title="오늘의 퀴즈북"
          description={`${confirmDailyStart.title}\n${confirmDailyStart.questionCount}문항의 퀴즈에 도전하시겠습니까?`}
          confirmLabel="시작"
          onCancel={() => setConfirmDailyStart(null)}
          onConfirm={() => {
            onStartDaily(confirmDailyStart);
            setConfirmDailyStart(null);
          }}
        />
      )}
    </>
  );
}

export function SoloTab({
  defaultQuizbook,
  savedQuizbooks,
  loading,
  onStartQuiz,
}: {
  defaultQuizbook: Quizbook | null;
  savedQuizbooks: Quizbook[];
  loading: boolean;
  onStartQuiz: (q: Quizbook) => void;
}) {
  const [confirmSoloStart, setConfirmSoloStart] = useState<Quizbook | null>(null);
  const infiniteQuizbook: Quizbook = {
    id: "all_random_official",
    title: "무한모드",
    category: "공식 랜덤",
    difficulty: "혼합",
    questionCount: 50,
    official: true,
    comment: "무한한 범위에서 공식 문제가 랜덤하게 출제됩니다.",
  };
  void defaultQuizbook;

  return (
    <>
      <div className="solo-tab-layout">
        <section className="solo-head">
          <h2>혼자하기</h2>
          <p>퀴즈북을 선택하고 바로 플레이해보세요</p>
        </section>

        <button className="solo-infinite-card" onClick={() => setConfirmSoloStart(infiniteQuizbook)}>
          <span className="solo-infinite-icon-wrap">∞</span>
          <span className="solo-infinite-main">
            <strong>무한모드</strong>
            <span>{infiniteQuizbook.comment}</span>
          </span>
          <span className="solo-infinite-play">▶</span>
        </button>

        <section className="solo-saved-head">
          <h3>저장한 퀴즈북</h3>
          <p>{savedQuizbooks.length}개</p>
        </section>

        {loading && (
          <section className="solo-loading">
            <span className="solo-loading-spinner" />
            <p>퀴즈북을 불러오는 중...</p>
          </section>
        )}

        {!loading && savedQuizbooks.length === 0 && (
          <section className="solo-empty">
            <div className="solo-empty-icon">🔖</div>
            <strong>저장한 퀴즈북이 없습니다</strong>
            <p>퀴즈북 탭에서 마음에 드는 퀴즈북을 저장해보세요.</p>
          </section>
        )}

        {!loading && savedQuizbooks.length > 0 && (
          <div className="solo-quizbook-list">
            {savedQuizbooks.map((q) => {
              const cardColor = getSoloQuizbookColor(q);
              return (
                <button key={q.id} className="solo-quizbook-card" onClick={() => setConfirmSoloStart(q)}>
                  <span className="solo-quizbook-count" style={{ backgroundColor: `${cardColor}1A`, color: cardColor }}>
                    <strong>{q.questionCount}</strong>
                    <small>문제</small>
                  </span>
                  <span className="solo-quizbook-main">
                    <span className="solo-quizbook-title-row">
                      <strong>{q.title}</strong>
                      {q.official && <em>공식</em>}
                    </span>
                    <span className="solo-quizbook-author">{q.creator || "퀴즈 제작자"}</span>
                    {Array.isArray(q.tags) && q.tags.length > 0 && (
                      <span className="solo-quizbook-tags">
                        {q.tags.slice(0, 3).map((tag) => (
                          <i key={`${q.id}-${tag}`}>#{tag}</i>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="solo-quizbook-play" style={{ color: cardColor }}>
                    ⏵
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {confirmSoloStart && (
        <ConfirmDialog
          title="게임 시작"
          description={`${confirmSoloStart.title}\n${confirmSoloStart.questionCount}문항의 퀴즈를 플레이하시겠습니까?`}
          confirmLabel="시작하기"
          variant="gameStart"
          onCancel={() => setConfirmSoloStart(null)}
          onConfirm={() => {
            onStartQuiz(confirmSoloStart);
            setConfirmSoloStart(null);
          }}
        />
      )}
    </>
  );
}

export function MultiTab({
  profile,
  savedQuizbooks,
  onRealtimeEvent,
  onStartMulti,
}: {
  profile: UserProfile;
  savedQuizbooks: Quizbook[];
  onRealtimeEvent?: (event: { type: string; payload?: Record<string, unknown> }) => void;
  onStartMulti: (mode: PlayMode, quizbook: Quizbook, roomId?: string, isHost?: boolean, immediateStart?: boolean, sendReady?: boolean) => void;
}) {
  const { addInfo } = useNotifications();
  const [roomName, setRoomName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [session, setSession] = useState<RoomSession | null>(null);
  const [status, setStatus] = useState("방을 만들거나 참가해 주세요.");
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isStartingGame, setIsStartingGame] = useState(false);
  const [selectedQuizbookId, setSelectedQuizbookId] = useState("all_random_official");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [confirmStartGame, setConfirmStartGame] = useState(false);
  const [confirmLeaveRoom, setConfirmLeaveRoom] = useState(false);
  const [showQuizbookPicker, setShowQuizbookPicker] = useState(false);
  const [showSelectedQuizbookInfo, setShowSelectedQuizbookInfo] = useState(false);
  const [pendingQuizbookChange, setPendingQuizbookChange] = useState<Quizbook | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [roomUserUid, setRoomUserUid] = useState("");
  const fallbackUid = useMemo(() => getOrCreateUserUid(), []);
  const userUid = profile.id || fallbackUid;
  const activeUserUid = roomUserUid || userUid;
  const wsClientRef = useRef<RealtimeClient | null>(null);
  const onRealtimeEventRef = useRef(onRealtimeEvent);
  const waitingChatBodyRef = useRef<HTMLDivElement | null>(null);
  const waitingChatStickBottomRef = useRef(true);
  const startGameTimeoutRef = useRef<number | null>(null);
  const readySentRef = useRef(false);
  const gameStartedRef = useRef(false);

  useEffect(() => {
    onRealtimeEventRef.current = onRealtimeEvent;
  }, [onRealtimeEvent]);

  const multiQuizbookOptions = useMemo(() => {
    const base: Quizbook[] = [
      {
        id: "all_random_official",
        title: "상식퀴즈 무한모드",
        category: "공식",
        difficulty: "혼합",
        questionCount: 50,
        official: true,
      },
    ];
    for (const item of savedQuizbooks) {
      if (item.id !== "all_random_official") {
        base.push(item);
      }
    }
    return base;
  }, [savedQuizbooks]);

  const selectedQuizbook = multiQuizbookOptions.find((item) => item.id === selectedQuizbookId) ?? multiQuizbookOptions[0];
  const waitingUsers = useMemo(() => {
    if (!session) return [];
    return [...session.members].sort((a, b) => {
      if (a === session.hostName) return -1;
      if (b === session.hostName) return 1;
      return a.localeCompare(b);
    });
  }, [session]);

  const refreshMembers = async () => {
    if (!session) return;
    setIsRefreshing(true);
    try {
      const members = await fetchWaitingUsers(session.roomId);
      setSession((prev) => (prev ? { ...prev, members } : prev));
    } catch (error) {
      setStatus(toErrorMessage(error));
    } finally {
      setIsRefreshing(false);
    }
  };

  const findQuizbookById = (qbid: string, title?: string): Quizbook => {
    const found = multiQuizbookOptions.find((item) => item.id === qbid);
    if (found) return found;
      return {
        id: qbid || "all_random_official",
        title: title || "멀티 퀴즈",
        category: "실시간",
        difficulty: "혼합",
        questionCount: qbid === "all_random_official" ? 50 : 20,
        official: qbid === "all_random_official",
      };
  };

  const enterMultiGame = (data: Record<string, unknown>, sendReady = false) => {
    if (!session) return;
    const alreadyStarted = gameStartedRef.current;
    if (alreadyStarted) return;
    gameStartedRef.current = true;
    if (startGameTimeoutRef.current != null) {
      window.clearTimeout(startGameTimeoutRef.current);
      startGameTimeoutRef.current = null;
    }
    setIsStartingGame(false);
    const qbid = String(data.qbid ?? session.qbid ?? selectedQuizbook.id);
    const qbTitle = String(data.qb_title ?? session.qbTitle ?? selectedQuizbook.title);
    onStartMulti("multi", findQuizbookById(qbid, qbTitle), session.roomId, Boolean(session.isHost), true, sendReady);
  };

  const handleIncomingWsMessage = (payload: unknown) => {
    if (typeof payload === "string") {
      const message = payload.trim();
      if (message) {
        setChatMessages((prev) => [...prev, { content: message }].slice(-80));
      }
      return;
    }

    if (!payload || typeof payload !== "object") return;
    const data = payload as Record<string, unknown>;
    const type = String(data.type ?? "");

    if (type === "chatReceive") {
      const message = String(data.chatReceiveMsg ?? "").trim();
      if (!message) return;
      setChatMessages((prev) => [...prev, { content: message }].slice(-80));
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "joined" || type === "user_joined" || type === "unjoined") {
      if (type === "unjoined") {
        readySentRef.current = false;
        gameStartedRef.current = false;
      }
      onRealtimeEventRef.current?.({ type, payload: data });
      void refreshMembers();
      return;
    }

    if (type === "quizbook_changed") {
      const qbid = String(data.qbid ?? "");
      const title = String(data.qb_title ?? "");
      if (!qbid) return;
      setSelectedQuizbookId(qbid);
      setSession((prev) => (prev ? { ...prev, qbid, qbTitle: title || prev.qbTitle } : prev));
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "host_changed") {
      const newHostUid = String(data.new_host_uid ?? "");
      const newHostName = String(data.new_host_name ?? "");
      setSession((prev) =>
        prev
          ? {
              ...prev,
              hostName: newHostName || prev.hostName,
              isHost: newHostUid === activeUserUid,
            }
          : prev
      );
      if (newHostName) {
        setStatus(`방장 변경: ${newHostName}`);
      }
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "game_started") {
      enterMultiGame(data, true);
      return;
    }

    if (type === "error") {
      if (startGameTimeoutRef.current != null) {
        window.clearTimeout(startGameTimeoutRef.current);
        startGameTimeoutRef.current = null;
      }
      setIsStartingGame(false);
      const message = String(data.message ?? "멀티 처리 중 오류가 발생했습니다.");
      setStatus(message);
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "all_connected") {
      setStatus("모든 참가자 준비가 완료되었습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "waiting") {
      const readyCount = Number(data.ready_count ?? 0);
      const totalMembers = Number(data.total_members ?? data.total_count ?? 0);
      const message = String(data.message ?? "다른 유저들을 기다리는 중입니다.");
      setStatus(`${message} (${readyCount}/${totalMembers})`);
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "connection_ready") {
      return;
    }

    if (type === "quiz_out") {
      // Fallback: if game_started was missed, quiz_out still means game has started.
      enterMultiGame(data, false);
      setStatus("문제 동기화 이벤트를 수신했습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "quiz_started") {
      setStatus("모든 플레이어 인트로 완료. 문제를 시작합니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "skip") {
      setStatus("스킵 이벤트를 수신했습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "game_over") {
      readySentRef.current = false;
      gameStartedRef.current = false;
      setStatus("게임 종료 이벤트를 수신했습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "host_changed") {
      setStatus("방장이 변경되었습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "unjoined") {
      setStatus("대기방에서 퇴장 처리되었습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "user_disconnected") {
      const userName = String(data.user_name ?? "알 수 없음");
      setStatus(`${userName} 님이 일시적으로 연결이 끊겼습니다.`);
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "user_joined") {
      setStatus("참가자가 재접속했습니다.");
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "connection_failed") {
      const message = String(data.message ?? "연결에 실패했습니다.");
      setStatus(message);
      onRealtimeEventRef.current?.({ type, payload: data });
      return;
    }

    if (type === "answer_correct" || type === "hint" || type === "skip_voted" || type === "hint_voted" || type === "state_sync") {
      if (type === "state_sync") {
        // Fallback: if game_started was missed, state_sync implies in-game state.
        enterMultiGame(data, false);
      }
      onRealtimeEventRef.current?.({ type, payload: data });
    }
  };

  useEffect(() => {
    const node = waitingChatBodyRef.current;
    if (!node) return;
    if (!waitingChatStickBottomRef.current) return;
    node.scrollTop = node.scrollHeight;
  }, [chatMessages, session?.roomId]);

  useEffect(() => {
    waitingChatStickBottomRef.current = true;
  }, [session?.roomId]);

  useEffect(() => {
    if (!session) {
      wsClientRef.current?.disconnect();
      wsClientRef.current = null;
      readySentRef.current = false;
      gameStartedRef.current = false;
      setWsConnected(false);
      return;
    }

    const client = new RealtimeClient({
      baseUrl: wsBaseUrl,
      onOpen: (reconnected) => {
        setWsConnected(true);
        setStatus((prev) => (prev ? prev : "대기방에 연결되었습니다."));
        onRealtimeEventRef.current?.({ type: "ws_opened", payload: { reconnected } });
      },
      onClose: () => {
        setWsConnected(false);
        onRealtimeEventRef.current?.({ type: "ws_closed" });
      },
      onReconnecting: (attempt) => {
        setStatus(`연결 재시도 중... (${attempt})`);
        onRealtimeEventRef.current?.({ type: "ws_reconnecting", payload: { attempt } });
      },
      onError: (message) => {
        setWsConnected(false);
        setStatus(message);
        onRealtimeEventRef.current?.({ type: "connection_failed", payload: { message } });
      },
      onMessage: handleIncomingWsMessage,
    });

    wsClientRef.current = client;
    let cancelled = false;
    void (async () => {
      const accessToken = await getAccessToken();
      if (cancelled) return;
      client.connect(session.roomId, activeUserUid, accessToken);
    })();
    setChatMessages([]);

    return () => {
      cancelled = true;
      client.disconnect();
      if (wsClientRef.current === client) {
        wsClientRef.current = null;
      }
      setWsConnected(false);
    };
  }, [session?.roomId, activeUserUid]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<Record<string, unknown>>;
      const payload = custom.detail;
      if (!payload || typeof payload !== "object") return;
      if (!session || !wsClientRef.current) return;
      if (payload.type === "ready") {
        if (readySentRef.current) return;
        readySentRef.current = true;
      }
      wsClientRef.current.send(payload);
    };
    window.addEventListener("kqa-multi-command", handler as EventListener);
    return () => {
      window.removeEventListener("kqa-multi-command", handler as EventListener);
    };
  }, [session?.roomId]);

  useEffect(() => {
    if (!session) return;
    void refreshMembers();
    const timer = window.setInterval(() => {
      void refreshMembers();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [session?.roomId]);

  useEffect(() => {
    if (!session?.qbid) return;
    setSelectedQuizbookId(session.qbid);
  }, [session?.qbid]);

  useEffect(() => {
    return () => {
      if (startGameTimeoutRef.current != null) {
        window.clearTimeout(startGameTimeoutRef.current);
        startGameTimeoutRef.current = null;
      }
    };
  }, []);

  const handleCreateRoom = async () => {
    if (isCreating) return;
    setIsCreating(true);

    try {
      const created = await withRetry(
        () =>
          createRoom({
            hostName: profile.nickname,
            hostUid: activeUserUid,
            roomName: roomName.trim() || `${profile.nickname}의 방`,
          }),
        { retries: 1, delayMs: 250 }
      );
      setRoomUserUid(activeUserUid);
      setSession(created);
      setStatus("방 생성 완료");
      setJoinCode("");
    } catch (error) {
      const msg = toErrorMessage(error);
      setStatus(msg.includes("Failed to fetch") ? "서버 연결에 실패했습니다. API/WS 주소(.env)를 확인해주세요." : msg);
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = async () => {
    if (isJoining) return;
    const normalized = normalizeRoomCode(joinCode);
    setJoinCode(normalized);

    if (!normalized) {
      setStatus("참가 코드가 비어 있습니다.");
      addInfo("방 참가", "참가 코드가 비어 있습니다.");
      return;
    }

    setIsJoining(true);
    try {
      const joined = await withRetry(
        () => joinRoom({ roomCode: normalized, userName: profile.nickname, userUid: activeUserUid }),
        { retries: 1, delayMs: 250 }
      );
      setRoomUserUid(activeUserUid);
      setSession(joined);
      if (joined.qbid) setSelectedQuizbookId(joined.qbid);
      setStatus("방 참가 완료");
      addInfo("방 참가", "방 참가 완료");
    } catch (error) {
      const msg = toErrorMessage(error);
      const nextMessage = msg.includes("Failed to fetch") ? "서버 연결에 실패했습니다. API/WS 주소(.env)를 확인해주세요." : msg;
      setStatus(nextMessage);
      addInfo("방 참가", nextMessage);
    } finally {
      setIsJoining(false);
    }
  };

  const handleChangeQuizbook = (qbid: string) => {
    const quizbook = multiQuizbookOptions.find((item) => item.id === qbid);
    if (!quizbook || !session?.isHost || !wsClientRef.current) return;
    setSelectedQuizbookId(qbid);
    wsClientRef.current.send({
      type: "change_quizbook",
      qbid: quizbook.id,
      qb_title: quizbook.title,
    });
  };

  const handleSendChat = () => {
    const message = chatInput.trim();
    if (!message || !wsClientRef.current || !session) return;
    wsClientRef.current.send({
      type: "chatSend",
      chatSendMsg: message,
    });
    setChatInput("");
  };

  const handleStartGame = () => {
    if (!session?.isHost || !wsClientRef.current) return;
    if (isStartingGame) return;
    // New round start: clear stale in-game latch from previous rounds.
    gameStartedRef.current = false;
    readySentRef.current = false;
    setIsStartingGame(true);
    if (startGameTimeoutRef.current != null) {
      window.clearTimeout(startGameTimeoutRef.current);
      startGameTimeoutRef.current = null;
    }
    startGameTimeoutRef.current = window.setTimeout(() => {
      setIsStartingGame(false);
      setStatus("게임 시작 응답이 지연되고 있습니다. 다시 시도해주세요.");
    }, 10000);
    wsClientRef.current.send({
      type: "start_game",
      host_uid: activeUserUid,
      qbid: selectedQuizbook.id,
    });
    setStatus("게임을 시작합니다...");
  };

  const handleLeaveRoom = () => {
    const leavingRoomId = session?.roomId;
    const leavingUid = activeUserUid;
    wsClientRef.current?.disconnect();
    wsClientRef.current = null;
    if (startGameTimeoutRef.current != null) {
      window.clearTimeout(startGameTimeoutRef.current);
      startGameTimeoutRef.current = null;
    }
    setIsStartingGame(false);
    readySentRef.current = false;
    gameStartedRef.current = false;
    setRoomUserUid("");
    setSession(null);
    setStatus("방을 나왔습니다.");
    setJoinCode("");
    if (leavingRoomId && leavingUid) {
      void leaveRoom(leavingRoomId, leavingUid).catch(() => undefined);
    }
  };

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<Record<string, unknown>>;
      const payload = custom.detail;
      if (!payload || typeof payload !== "object") return;
      const action = String(payload.action ?? "");
      if (action !== "leave_room") return;
      handleLeaveRoom();
    };
    window.addEventListener("kqa-multi-ui", handler as EventListener);
    return () => {
      window.removeEventListener("kqa-multi-ui", handler as EventListener);
    };
  }, [session?.roomId]);

  return (
    <div className={session ? "multi-tab-layout multi-tab-layout-room" : "multi-tab-layout"}>
      {!session && (
        <section className="multi-head">
          <h2>같이하기</h2>
          <p>친구와 실시간으로 겨뤄보세요</p>
        </section>
      )}

      {!session ? (
        <>
          <section className="multi-join-card">
            <div className="multi-card-head">
              <span className="multi-card-icon">🚪</span>
              <h3>방 참가</h3>
            </div>
            <label>
              방 코드
              <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="방 코드를 입력하세요" />
            </label>
            <button className="multi-btn-join" onClick={() => void handleJoinRoom()} disabled={isJoining}>
              {isJoining ? "참가 중..." : "참가하기"}
            </button>
          </section>

          <section className="multi-create-card">
            <div className="multi-card-head">
              <span className="multi-card-icon">➕</span>
              <h3>방 생성</h3>
            </div>
            <label>
              방 제목
              <input
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="방 제목을 입력해주세요 (공백시 랜덤생성)"
              />
            </label>
            <button className="multi-btn-create" onClick={() => void handleCreateRoom()} disabled={isCreating}>
              {isCreating ? "생성 중..." : "방 생성하기"}
            </button>
          </section>
        </>
      ) : (
        <>
          <div className="multi-room-screen">
            <section className="card multi-room-stage multi-room-stage-full">
              <div className="waiting-room-zones">
                <section className="waiting-room-zone-top">
                  <section className="waiting-room-topbar">
                    <div className="waiting-room-top-primary">
                      <strong>{session.roomName}</strong>
                      <p>참가 코드: {session.roomCode || "자동 코드"}</p>
                    </div>
                    <button
                      className="waiting-room-top-quizbook"
                      onClick={() => {
                        setShowSelectedQuizbookInfo(true);
                      }}
                    >
                      <div className="waiting-room-top-quizbook-row">
                        <div className="waiting-room-top-quizbook-text">
                          <span className="waiting-room-top-label">
                            선택된 퀴즈북
                            <i
                              onClick={(event) => {
                                event.stopPropagation();
                                setShowSelectedQuizbookInfo(true);
                              }}
                            >
                              ?
                            </i>
                          </span>
                          <strong>{selectedQuizbook.title}</strong>
                        </div>
                        {session.isHost && (
                          <em
                            onClick={(event) => {
                              event.stopPropagation();
                              setShowQuizbookPicker(true);
                            }}
                          >
                            변경
                          </em>
                        )}
                      </div>
                    </button>
                    <div className={wsConnected ? "waiting-room-top-connection connected" : "waiting-room-top-connection disconnected"}>
                      <span>연결 상태</span>
                      <strong>{wsConnected ? "연결됨" : "끊김"}</strong>
                      {!wsConnected && (
                        <button className="secondary-button" onClick={() => wsClientRef.current?.manualReconnect()}>
                          재연결
                        </button>
                      )}
                    </div>
                    <button className="waiting-room-top-leave" onClick={() => setConfirmLeaveRoom(true)}>
                      방 나가기
                    </button>
                  </section>
                </section>

                <section className="waiting-room-zone-main">
                  <section className="waiting-room-layout">
                    <aside className="waiting-room-sidebar">
                      <button
                        className={session.isHost ? "waiting-room-start host" : "waiting-room-start"}
                        onClick={() => {
                          if (!session.isHost || isStartingGame) return;
                          setConfirmStartGame(true);
                        }}
                        disabled={!wsConnected || !session.isHost || isStartingGame}
                      >
                        {session.isHost ? (isStartingGame ? "시작 중..." : "게임시작") : "심심하다"}
                      </button>
                      <div className="waiting-room-users-panel">
                        <div className="waiting-room-users-title">유저목록</div>
                        <div className="waiting-room-users-body">
                          {waitingUsers.length === 0 ? (
                            <p>참가자가 없습니다.</p>
                          ) : (
                            waitingUsers.map((name) => (
                              <p key={name}>
                                {session.hostName === name ? "[HOST] " : ""}
                                {name}
                              </p>
                            ))
                          )}
                        </div>
                      </div>
                    </aside>

                    <div className="waiting-room-main">
                      <section className="waiting-room-chat">
                        <div
                          className="waiting-room-chat-body"
                          ref={waitingChatBodyRef}
                          onWheel={(e) => {
                            const node = e.currentTarget;
                            node.scrollTop += e.deltaY;
                            e.preventDefault();
                          }}
                          onScroll={(e) => {
                            const node = e.currentTarget;
                            const distanceFromBottom = node.scrollHeight - node.scrollTop - node.clientHeight;
                            waitingChatStickBottomRef.current = distanceFromBottom < 24;
                          }}
                        >
                          {chatMessages.length === 0 ? <p>아직 메시지가 없습니다.</p> : <ChatMessages messages={chatMessages} isIngame={false} />}
                        </div>
                      </section>

                      <section className="waiting-room-input">
                        <input
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSendChat();
                          }}
                          placeholder="메시지를 입력하세요"
                        />
                        <button onClick={handleSendChat} disabled={!wsConnected || !chatInput.trim()}>
                          전송
                        </button>
                      </section>
                    </div>
                  </section>
                </section>

                <section className="waiting-room-zone-ad" aria-label="광고판">
                  <div className="waiting-room-ad-art" aria-hidden="true">
                    <span className="orb orb-a" />
                    <span className="orb orb-b" />
                    <span className="orb orb-c" />
                    <span className="spark spark-a" />
                    <span className="spark spark-b" />
                    <span className="spark spark-c" />
                  </div>
                  <div className="waiting-room-ad-copy">
                    <strong>AD BOARD</strong>
                    <p>여기에 광고 이미지/배너를 배치할 수 있습니다.</p>
                  </div>
                </section>

              </div>

              {confirmStartGame && (
                <ConfirmDialog
                  title="게임 시작"
                  description="현재 방으로 게임을 시작할까요?"
                  confirmLabel="시작"
                  onCancel={() => setConfirmStartGame(false)}
                  onConfirm={() => {
                    setConfirmStartGame(false);
                    handleStartGame();
                  }}
                />
              )}
              {confirmLeaveRoom && (
                <ConfirmDialog
                  title="방 나가기"
                  description="현재 방을 나가시겠습니까?"
                  confirmLabel="나가기"
                  onCancel={() => setConfirmLeaveRoom(false)}
                  onConfirm={() => {
                    setConfirmLeaveRoom(false);
                    handleLeaveRoom();
                  }}
                />
              )}
              {showQuizbookPicker && (
                <div className="modal-backdrop">
                  <div className="modal-card dialog-card">
                    <div className="modal-header">
                      <h3>퀴즈북 선택</h3>
                    </div>
                    <div className="modal-content dialog-body">
                      {multiQuizbookOptions.map((quizbook) => (
                        <button
                          key={`wait-pick-${quizbook.id}`}
                          className="waiting-quizbook-item"
                          onClick={() => {
                            setShowQuizbookPicker(false);
                            setPendingQuizbookChange(quizbook);
                          }}
                        >
                          <strong>{quizbook.title}</strong>
                          <span>
                            {quizbook.category} · {quizbook.difficulty} · {quizbook.questionCount}문항
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="dialog-actions">
                      <button className="secondary-button" onClick={() => setShowQuizbookPicker(false)}>닫기</button>
                    </div>
                  </div>
                </div>
              )}
              {showSelectedQuizbookInfo && (
                <div className="modal-backdrop" onClick={() => setShowSelectedQuizbookInfo(false)}>
                  <div className="modal-card dialog-card" onClick={(event) => event.stopPropagation()}>
                    <div className="modal-header">
                      <h3>현재 선택된 퀴즈북</h3>
                    </div>
                    <div className="modal-content dialog-body">
                      <div className="message-box">
                        <p><strong>{selectedQuizbook.title}</strong></p>
                        <p>카테고리: {selectedQuizbook.category}</p>
                        <p>난이도: {selectedQuizbook.difficulty}</p>
                        <p>문항 수: {selectedQuizbook.questionCount}문항</p>
                        <p>구분: {selectedQuizbook.official ? "공식" : selectedQuizbook.certified ? "인증" : "일반"}</p>
                        {selectedQuizbook.comment ? <p>설명: {selectedQuizbook.comment}</p> : null}
                        {selectedQuizbook.creator ? <p>제작자: {selectedQuizbook.creator}</p> : null}
                      </div>
                    </div>
                    <div className="dialog-actions">
                      <button className="secondary-button" onClick={() => setShowSelectedQuizbookInfo(false)}>닫기</button>
                    </div>
                  </div>
                </div>
              )}
              {pendingQuizbookChange && (
                <ConfirmDialog
                  title="퀴즈북 변경"
                  description={`'${pendingQuizbookChange.title}'(으)로 변경할까요?`}
                  confirmLabel="변경"
                  onCancel={() => setPendingQuizbookChange(null)}
                  onConfirm={() => {
                    handleChangeQuizbook(pendingQuizbookChange.id);
                    setPendingQuizbookChange(null);
                  }}
                />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export function QuizbookTab({
  profile,
  quizbooks,
  allQuizbooks,
  loading,
  loadingMore,
  hasMore,
  searchError,
  savedIds,
  myQuizbookIds,
  busy,
  onSearch,
  onLoadMore,
  onRefreshSearch,
  onAddById,
  onStartQuiz,
  onToggleSaved,
  onDeleteMyQuizbook,
  onOpenQuizbookManager,
  onOpenQuizbookSearch,
  onOpenMakingQuizbook,
  onCloseSearch,
  onCreate,
  forcedType,
  onForcedTypeConsumed,
  mode = "main",
  initialCreateOpen = false,
}: {
  profile: UserProfile;
  quizbooks: Quizbook[];
  allQuizbooks: Quizbook[];
  loading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  searchError: string;
  savedIds: string[];
  myQuizbookIds: string[];
  busy: string;
  onSearch: (type: "official" | "all" | "my", searchType: "title" | "category" | "creator", query: string) => void;
  onLoadMore: () => void;
  onRefreshSearch: () => void;
  onAddById: (id: string) => Promise<Quizbook | null>;
  onStartQuiz: (quizbook: Quizbook) => void;
  onToggleSaved: (id: string) => void;
  onDeleteMyQuizbook: (id: string) => Promise<void>;
  onOpenQuizbookManager: (target: "saved" | "my") => void;
  onOpenQuizbookSearch?: () => void;
  onOpenMakingQuizbook?: () => void;
  onCloseSearch?: () => void;
  onCreate: (input: {
    title: string;
    comment: string;
    tags: string[];
    isPublic: boolean;
    quizzes: DbQuiz[];
  }) => Promise<boolean>;
  forcedType?: "official" | "all" | "my";
  onForcedTypeConsumed?: () => void;
  mode?: "main" | "search" | "making";
  initialCreateOpen?: boolean;
}) {
  const { addInfo } = useNotifications();
  const [type, setType] = useState<"official" | "all" | "my">("all");
  const [searchType, setSearchType] = useState<"title" | "category" | "creator">("title");
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [createQuizzes, setCreateQuizzes] = useState<CreateQuizItem[]>([makeEmptyCreateQuiz()]);
  const [currentCreateIndex, setCurrentCreateIndex] = useState(0);
  const [createTags, setCreateTags] = useState<string[]>([]);
  const [createTagInput, setCreateTagInput] = useState("");
  const [createTagError, setCreateTagError] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [sortKey, setSortKey] = useState<
    "latest" | "questions-desc" | "questions-asc" | "played-desc" | "recommended-desc"
  >("latest");
  const [confirmSaveQuizbook, setConfirmSaveQuizbook] = useState<Quizbook | null>(null);
  const [confirmCreateQuizbook, setConfirmCreateQuizbook] = useState<{
    title: string;
    comment: string;
    tags: string[];
    isPublic: boolean;
    quizzes: DbQuiz[];
  } | null>(null);
  const [detailQuizbook, setDetailQuizbook] = useState<Quizbook | null>(null);
  const [notice, setNotice] = useState("");
  const [addByIdInput, setAddByIdInput] = useState("");
  const [addingById, setAddingById] = useState(false);
  const [showCreateSection, setShowCreateSection] = useState(initialCreateOpen);
  const [showCreateInfoDialog, setShowCreateInfoDialog] = useState(false);
  const [createTipLabel, setCreateTipLabel] = useState<string | null>(null);
  const [isCreateTtsPlaying, setIsCreateTtsPlaying] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState("");
  const [draftRestoreCandidate, setDraftRestoreCandidate] = useState<ReturnType<typeof loadQuizbookDraft> | null>(null);
  const [confirmDiscardCreate, setConfirmDiscardCreate] = useState(false);
  const pendingCloseCreateActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onSearch(type, searchType, appliedQuery);
  }, [appliedQuery, onSearch, searchType, type]);

  useEffect(() => {
    if (!forcedType) return;
    setType(forcedType);
    onForcedTypeConsumed?.();
  }, [forcedType, onForcedTypeConsumed]);

  useEffect(() => {
    setShowCreateSection(initialCreateOpen);
  }, [initialCreateOpen]);

  useEffect(() => {
    return () => {
      ttsService.stop();
    };
  }, []);

  useEffect(() => {
    if (!isCreateTtsPlaying) return;
    ttsService.stop();
    setIsCreateTtsPlaying(false);
  }, [currentCreateIndex]);

  useEffect(() => {
    if (!hasQuizbookDraft()) {
      setDraftLoaded(true);
      return;
    }
    const draft = loadQuizbookDraft();
    if (draft) {
      setDraftRestoreCandidate(draft);
      setDraftSavedAt(draft.savedAt);
    }
    setDraftLoaded(true);
  }, []);

  const clearDraft = () => {
    deleteQuizbookDraft();
    setDraftSavedAt("");
  };

  const saveCurrentDraft = () => {
    const currentQuiz = createQuizzes[currentCreateIndex] ?? makeEmptyCreateQuiz();
    saveQuizbookDraft({
      title: title.trim(),
      category: toKoreanCategoryLabel(currentQuiz.category),
      difficulty: CREATE_DIFFICULTY_OPTIONS.find((item) => item.value === currentQuiz.difficulty)?.label ?? "보통",
      count: createQuizzes.length,
      comment: comment.trim(),
      tags: createTags,
      isPublic,
      quizzes: createQuizzes,
      currentIndex: currentCreateIndex,
    });
    setDraftSavedAt(new Date().toISOString());
  };

  const restoreDraft = () => {
    if (!draftRestoreCandidate) return;
    setTitle(draftRestoreCandidate.title);
    setCreateQuizzes(
      draftRestoreCandidate.quizzes && draftRestoreCandidate.quizzes.length > 0
        ? draftRestoreCandidate.quizzes.map((quiz) => ({
            answer: quiz.answer,
            hint: quiz.hint,
            explanation: quiz.explanation,
            category: quiz.category,
            difficulty: quiz.difficulty,
            detailCategory: quiz.detailCategory,
            playTime: quiz.playTime,
          }))
        : Array.from({ length: draftRestoreCandidate.count }, () => makeEmptyCreateQuiz())
    );
    setCurrentCreateIndex(
      Math.max(
        0,
        Math.min(Number(draftRestoreCandidate.currentIndex ?? 0), (draftRestoreCandidate.quizzes?.length ?? draftRestoreCandidate.count) - 1)
      )
    );
    setComment(draftRestoreCandidate.comment);
    setCreateTags(draftRestoreCandidate.tags);
    setCreateTagInput("");
    setCreateTagError("");
    setIsPublic(draftRestoreCandidate.isPublic);
    setDraftSavedAt(draftRestoreCandidate.savedAt);
    setDraftRestoreCandidate(null);
    setNotice("임시저장을 불러왔습니다.");
  };

  const startNewFromDraft = () => {
    setDraftRestoreCandidate(null);
    clearDraft();
  };

  const validateCreateInfo = () => {
    const titleTrimmed = title.trim();
    const commentTrimmed = comment.trim();
    const plainTextRegex = /^[가-힣a-zA-Z0-9\s]+$/;

    if (!titleTrimmed) {
      addInfo("퀴즈북", "제목을 입력해주세요.");
      return false;
    }
    if (!commentTrimmed) {
      addInfo("퀴즈북", "제작자의 한마디를 입력해주세요.");
      return false;
    }
    if (titleTrimmed.length < 2 || titleTrimmed.length > 40) {
      addInfo("퀴즈북", "제목은 2~40자여야 합니다.");
      return false;
    }
    if (!plainTextRegex.test(titleTrimmed)) {
      addInfo("퀴즈북", "제목에는 특수문자를 사용할 수 없습니다.");
      return false;
    }
    if (!plainTextRegex.test(commentTrimmed)) {
      addInfo("퀴즈북", "제작자의 한마디에는 특수문자를 사용할 수 없습니다.");
      return false;
    }
    return true;
  };

  const validateCreateQuizzes = () => {
    const quizRegex = /^[가-힣a-zA-Z0-9\s]+$/;
    const answerRegex = /^[가-힣a-zA-Z0-9\s,]+$/;

    for (let index = 0; index < createQuizzes.length; index += 1) {
      const quiz = createQuizzes[index];
      const quizNumber = index + 1;
      if (!quiz.answer.trim()) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 정답을 입력해주세요.`);
        setCurrentCreateIndex(index);
        return false;
      }
      if (!answerRegex.test(quiz.answer.trim())) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 정답에 특수문자를 사용할 수 없습니다. (복수정답은 ","로 구분)`);
        setCurrentCreateIndex(index);
        return false;
      }
      if (!quiz.hint.trim()) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 힌트를 입력해주세요.`);
        setCurrentCreateIndex(index);
        return false;
      }
      if (!quiz.explanation.trim()) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 설명을 입력해주세요.`);
        setCurrentCreateIndex(index);
        return false;
      }
      if (!quizRegex.test(quiz.explanation.trim())) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 설명에 특수문자를 사용할 수 없습니다.`);
        setCurrentCreateIndex(index);
        return false;
      }
      if (Number(quiz.playTime) < 60) {
        addInfo("퀴즈북", `${quizNumber}번 퀴즈: 시간은 최소 60초 이상이어야 합니다.`);
        setCurrentCreateIndex(index);
        return false;
      }
    }

    return true;
  };

  const handleCreate = async () => {
    if (!profile.isMember) {
      addInfo("안내", "회원만 생성할 수 있습니다.");
      return;
    }
    const titleTrimmed = title.trim();
    const commentTrimmed = comment.trim();
    const answerTextRegex = /^[가-힣a-zA-Z0-9\s,]+$/;

    if (!validateCreateInfo()) return;
    for (const tag of createTags) {
      if (!answerTextRegex.test(tag)) {
        addInfo("퀴즈북", "태그에는 특수문자나 공백을 사용할 수 없습니다.");
        return;
      }
    }
    if (!validateCreateQuizzes()) return;

    setConfirmCreateQuizbook({
      title: titleTrimmed,
      comment: commentTrimmed,
      tags: createTags,
      isPublic,
      quizzes: createQuizzes.map((quiz) => ({
        answer: [quiz.answer.trim()],
        hint: [quiz.hint.trim()],
        explanation: quiz.explanation.trim(),
        category: quiz.category as DbQuiz["category"],
        detailCategory: quiz.detailCategory.trim(),
        playTime: Math.max(60, Number(quiz.playTime) || 60),
        difficulty: quiz.difficulty as DbQuiz["difficulty"],
      })),
    });
  };

  const hasUnsavedCreateInput = () => {
    return Boolean(
      title.trim() ||
      comment.trim() ||
      createTags.length > 0 ||
      createQuizzes.length > 1 ||
      createQuizzes.some((quiz) =>
        Boolean(
          quiz.answer.trim() ||
          quiz.hint.trim() ||
          quiz.explanation.trim() ||
          quiz.detailCategory.trim() ||
          quiz.category !== "knowledge" ||
          quiz.difficulty !== "normal" ||
          Number(quiz.playTime) !== 60
        )
      ) ||
      isPublic !== true
    );
  };

  const addCreateTag = () => {
    const nextTag = createTagInput.trim();
    const tagRegex = /^[가-힣a-zA-Z0-9]+$/;

    if (!nextTag) {
      setCreateTagError("태그를 입력해주세요.");
      return;
    }
    if (createTags.length >= 4) {
      setCreateTagError("태그는 최대 4개까지 등록 가능합니다.");
      return;
    }
    if (!tagRegex.test(nextTag)) {
      setCreateTagError("태그에 특수문자나 공백을 사용할 수 없습니다.");
      return;
    }
    if (createTags.includes(nextTag)) {
      setCreateTagError("이미 추가된 태그입니다.");
      return;
    }

    setCreateTags((prev) => [...prev, nextTag]);
    setCreateTagInput("");
    setCreateTagError("");
  };

  const removeCreateTag = (tag: string) => {
    setCreateTags((prev) => prev.filter((item) => item !== tag));
    setCreateTagError("");
  };

  const currentCreateQuiz = createQuizzes[currentCreateIndex] ?? makeEmptyCreateQuiz();
  const visibleCreateNavButtonCount =
    (currentCreateIndex > 0 ? 1 : 0) + (currentCreateIndex < createQuizzes.length - 1 ? 1 : 0);

  const updateCurrentCreateQuiz = (patch: Partial<CreateQuizItem>) => {
    setCreateQuizzes((prev) =>
      prev.map((quiz, index) => (index === currentCreateIndex ? { ...quiz, ...patch } : quiz))
    );
  };

  const goToPreviousCreateQuiz = () => {
    setCurrentCreateIndex((prev) => Math.max(0, prev - 1));
  };

  const goToNextCreateQuiz = () => {
    setCurrentCreateIndex((prev) => Math.min(createQuizzes.length - 1, prev + 1));
  };

  const addCreateQuizCard = () => {
    setCreateQuizzes((prev) => [...prev, makeEmptyCreateQuiz()]);
    setCurrentCreateIndex(createQuizzes.length);
  };

  const deleteCurrentCreateQuiz = () => {
    if (createQuizzes.length <= 1) return;
    setCreateQuizzes((prev) => prev.filter((_, index) => index !== currentCreateIndex));
    setCurrentCreateIndex((prev) => Math.max(0, Math.min(prev - 1, createQuizzes.length - 2)));
  };

  const openCreateInfoDialog = () => {
    if (!profile.isMember) {
      addInfo("안내", "회원만 생성할 수 있습니다.");
      return;
    }
    if (!validateCreateQuizzes()) {
      return;
    }
    setShowCreateInfoDialog(true);
  };

  const toggleCreateTts = async () => {
    if (isCreateTtsPlaying) {
      ttsService.stop();
      setIsCreateTtsPlaying(false);
      return;
    }
    const text = currentCreateQuiz.explanation.trim();
    if (!text) {
      addInfo("TTS", "재생할 설명이 없습니다.");
      return;
    }
    setIsCreateTtsPlaying(true);
    try {
      await ttsService.speak(text, currentCreateQuiz.difficulty as DbQuiz["difficulty"]);
    } catch {
      addInfo("TTS", "설명 재생에 실패했습니다.");
    } finally {
      setIsCreateTtsPlaying(false);
    }
  };

  const runCloseCreateAction = (action: () => void) => {
    if (hasUnsavedCreateInput()) {
      pendingCloseCreateActionRef.current = action;
      setConfirmDiscardCreate(true);
      return;
    }
    action();
  };

  const executeCreate = async (input: {
    title: string;
    comment: string;
    tags: string[];
    isPublic: boolean;
    quizzes: DbQuiz[];
  }) => {
    const ok = await onCreate(input);
    if (!ok) return;
    clearDraft();
    setTitle("");
    setCreateQuizzes([makeEmptyCreateQuiz()]);
    setCurrentCreateIndex(0);
    setComment("");
    setCreateTags([]);
    setCreateTagInput("");
    setCreateTagError("");
    setIsPublic(true);
    onRefreshSearch();
    setNotice("퀴즈북 생성 완료");
    if (mode === "making") {
      onCloseSearch?.();
    }
  };

  const sortedQuizbooks = useMemo(() => {
    const items = [...quizbooks];
    if (sortKey === "questions-desc") {
      items.sort((a, b) => b.questionCount - a.questionCount || a.title.localeCompare(b.title));
      return items;
    }
    if (sortKey === "questions-asc") {
      items.sort((a, b) => a.questionCount - b.questionCount || a.title.localeCompare(b.title));
      return items;
    }
    if (sortKey === "played-desc") {
      items.sort((a, b) => (b.playedCount ?? 0) - (a.playedCount ?? 0) || a.title.localeCompare(b.title));
      return items;
    }
    if (sortKey === "recommended-desc") {
      items.sort((a, b) => (b.recommendedCount ?? 0) - (a.recommendedCount ?? 0) || a.title.localeCompare(b.title));
      return items;
    }
    return items;
  }, [quizbooks, sortKey]);

  const previewQuizbooks = useMemo(() => sortedQuizbooks.slice(0, 6), [sortedQuizbooks]);

  const handleAddById = async () => {
    const id = addByIdInput.trim();
    if (!id) {
      addInfo("퀴즈북", "퀴즈북 ID를 입력해 주세요.");
      return;
    }
    if (!profile.isMember) {
      addInfo("안내", "회원만 저장할 수 있습니다.");
      return;
    }
    if (savedIds.includes(id)) {
      addInfo("퀴즈북", "이미 담은 퀴즈북입니다.");
      return;
    }

    setAddingById(true);
    try {
      const found = await onAddById(id);
      if (!found) {
        addInfo("퀴즈북", "해당 ID의 퀴즈북을 찾을 수 없습니다.");
        return;
      }
      setConfirmSaveQuizbook(found);
    } finally {
      setAddingById(false);
    }
  };

  return (
    <div className={mode === "main" ? "quizbook-tab-root" : "tab-grid"}>
      {mode !== "making" ? (mode === "main" ? (
        <section className="quizbook-main-layout">
          <div className="quizbook-main-header">
            <h2>퀴즈북</h2>
            <p>다양한 퀴즈북을 탐색하고 저장해보세요</p>
          </div>

          <div className="quizbook-main-top">
            <div className="quizbook-main-addid">
              <div className="quizbook-main-addid-head">
                <span>🧩</span>
                <strong>퀴즈북 ID로 담기</strong>
              </div>
              <div className="quizbook-main-addid-row">
                <input
                  value={addByIdInput}
                  onChange={(e) => setAddByIdInput(e.target.value)}
                  placeholder="퀴즈북 ID 입력"
                />
                <button onClick={() => void handleAddById()} disabled={addingById}>
                  {addingById ? "조회 중..." : "담기"}
                </button>
              </div>
            </div>
          </div>

          <div className="quizbook-main-desktop-panel">
            <div className="quizbook-main-desktop-search card">
              <div className="quizbook-main-panel-head">
                <div>
                  <strong>퀴즈북 검색</strong>
                </div>
                <button className="quizbook-refresh-button" onClick={onRefreshSearch} aria-label="새로고침">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path
                      d="M12 5a7 7 0 1 1-6.32 4H3l3.5-3.5L10 9H7.2A5 5 0 1 0 12 7c1.11 0 2.13.36 2.96.96l1.42-1.42A6.96 6.96 0 0 0 12 5Z"
                      fill="currentColor"
                    />
                  </svg>
                </button>
              </div>

              <div className="quizbook-main-search-type-label">검색 기준</div>
              <div className="quizbook-main-search-chips">
                <button className={searchType === "title" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("title")}>
                  제목
                </button>
                <button className={searchType === "category" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("category")}>
                  태그
                </button>
                <button className={searchType === "creator" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("creator")}>
                  제작자
                </button>
              </div>

              <div className="quizbook-main-search-field">
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={
                    searchType === "title"
                      ? "퀴즈북 제목을 입력하세요"
                      : searchType === "category"
                        ? "태그를 입력하세요"
                        : "제작자 이름을 입력하세요"
                  }
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    const query = searchInput.trim();
                    if (!query) {
                      addInfo("퀴즈북", "검색어를 입력해 주세요.");
                      return;
                    }
                    setAppliedQuery(query);
                  }}
                />
                {searchInput.trim() ? (
                  <button
                    className="quizbook-main-search-icon ghost"
                    onClick={() => {
                      setSearchInput("");
                      setAppliedQuery("");
                    }}
                    aria-label="검색어 지우기"
                  >
                    ×
                  </button>
                ) : null}
                <button
                  className="quizbook-main-search-icon"
                  onClick={() => {
                    const query = searchInput.trim();
                    if (!query) {
                      addInfo("퀴즈북", "검색어를 입력해 주세요.");
                      return;
                    }
                    setAppliedQuery(query);
                  }}
                  aria-label="검색"
                >
                  검색
                </button>
              </div>

              <span className="quizbook-main-search-type-label">필터 기준</span>
              <div className="quizbook-main-search-tabs">
                <button className={type === "official" ? "primary-button" : "secondary-button"} onClick={() => setType("official")}>
                  공식 퀴즈북
                </button>
                <button className={type === "all" ? "primary-button" : "secondary-button"} onClick={() => setType("all")}>
                  모든 퀴즈북
                </button>
                <button className={type === "my" ? "primary-button" : "secondary-button"} onClick={() => setType("my")}>
                  내 퀴즈북
                </button>
              </div>

              <div className="quizbook-main-search-summary">
                <span>{type === "official" ? "공식 퀴즈북" : type === "my" ? "내 퀴즈북" : "모든 퀴즈북"}</span>
                <span>{appliedQuery ? `검색어: ${appliedQuery}` : "검색어 없이 전체 목록을 보는 중"}</span>
              </div>

              {loading && <p>불러오는 중...</p>}
              {!loading && (
                <div className="quizbook-main-search-results">
                  {previewQuizbooks.length === 0 ? (
                    <p className="message-box">조건에 맞는 퀴즈북이 없습니다.</p>
                  ) : (
                    <QuizbookList
                      items={previewQuizbooks}
                      savedIds={savedIds}
                      canSave={profile.isMember}
                      onOpenDetail={(quizbook) => setDetailQuizbook(quizbook)}
                      onToggleSaved={(quizbook) => {
                        if (!profile.isMember) {
                          addInfo("안내", "회원만 저장할 수 있습니다.");
                          return;
                        }
                        if (savedIds.includes(quizbook.id)) {
                          addInfo("퀴즈북", "이미 담은 퀴즈북입니다.");
                          return;
                        }
                        setConfirmSaveQuizbook(quizbook);
                      }}
                    />
                  )}
                </div>
              )}

              {!!searchError && (
                <div className="message-box">
                  <p>검색 오류: {searchError}</p>
                  <button className="secondary-button" onClick={onRefreshSearch}>
                    다시 시도
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="quizbook-main-bottom">
            <button className="secondary-button" onClick={() => onOpenQuizbookManager("saved")}>
              내가 담은 퀴즈북
            </button>
            <button
              className="primary-button"
              onClick={() => {
                if (!profile.isMember) {
                  setNotice("회원만 생성할 수 있습니다.");
                  return;
                }
                onOpenMakingQuizbook?.();
              }}
            >
              퀴즈북 만들기
            </button>
          </div>
          {notice && <p className="message-box">{notice}</p>}
        </section>
      ) : (
        <section className="card">
          {mode === "search" && (
            <>
              <div className="inline-action">
                <button className={type === "official" ? "primary-button" : "secondary-button"} onClick={() => setType("official")}>
                  공식
                </button>
                <button className={type === "all" ? "primary-button" : "secondary-button"} onClick={() => setType("all")}>
                  전체
                </button>
                <button className={type === "my" ? "primary-button" : "secondary-button"} onClick={() => setType("my")}>
                  내 퀴즈북
                </button>
              </div>

              <div className="inline-action">
                <button className={searchType === "title" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("title")}>
                  제목
                </button>
                <button className={searchType === "category" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("category")}>
                  태그
                </button>
                <button className={searchType === "creator" ? "primary-button" : "secondary-button"} onClick={() => setSearchType("creator")}>
                  제작자
                </button>
              </div>

              <div className="inline-action">
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={searchType === "title" ? "퀴즈북 제목" : searchType === "category" ? "태그" : "제작자 이름"}
                />
                <button
                  className="primary-button"
                  onClick={() => {
                    const query = searchInput.trim();
                    setAppliedQuery(query);
                  }}
                >
                  검색
                </button>
                <button className="secondary-button" onClick={onRefreshSearch}>
                  새로고침
                </button>
              </div>

              {loading && <p>불러오는 중...</p>}
              {!loading && (
                <QuizbookList
                  items={sortedQuizbooks}
                  savedIds={savedIds}
                  canSave={profile.isMember}
                  onOpenDetail={(quizbook) => setDetailQuizbook(quizbook)}
                  onToggleSaved={(quizbook) => {
                    if (!profile.isMember) {
                      addInfo("안내", "회원만 저장할 수 있습니다.");
                      return;
                    }
                    setConfirmSaveQuizbook(quizbook);
                  }}
                />
              )}

              {!!searchError && (
                <div className="message-box">
                  <p>검색 오류: {searchError}</p>
                  <button className="secondary-button" onClick={onRefreshSearch}>
                    다시 시도
                  </button>
                </div>
              )}

              {hasMore && (
                <button className="secondary-button" onClick={onLoadMore} disabled={loading || loadingMore}>
                  {loadingMore ? "더 불러오는 중..." : "더 불러오기"}
                </button>
              )}
            </>
          )}
          {notice && <p className="message-box">{notice}</p>}

          {mode === "search" ? (
            <div className="inline-action">
              <button className="primary-button" onClick={() => {
                if (!showCreateSection) {
                  if (!profile.isMember) {
                    setNotice("회원만 생성할 수 있습니다.");
                    return;
                  }
                  setShowCreateSection(true);
                  return;
                }
                runCloseCreateAction(() => setShowCreateSection(false));
              }}>
                {showCreateSection ? "만들기 닫기" : "퀴즈북 만들기"}
              </button>
              <button className="secondary-button" onClick={() => runCloseCreateAction(() => onCloseSearch?.())}>
                닫기
              </button>
            </div>
          ) : (
            <div className="inline-action">
              <button className="secondary-button" onClick={() => runCloseCreateAction(() => onCloseSearch?.())}>
                닫기
              </button>
            </div>
          )}
        </section>
      )) : null}

      {(showCreateSection && mode === "search") || mode === "making" ? (
        <section className="quizbook-create-shell card">
          <div className="quizbook-create-header">
            <div className="quizbook-create-header-main">
              <h3>퀴즈북 만들기</h3>
              <div className="quizbook-create-coins">
                <span className="quizbook-create-coin-icon" aria-hidden="true">●</span>
                <span className={profile.coins >= 1000 ? "quizbook-create-coin-text" : "quizbook-create-coin-text is-low"}>
                  보유: {profile.coins}
                </span>
                <span className="quizbook-create-coin-text"> / 필요: 1000</span>
              </div>
            </div>
            <div className="quizbook-create-progress" aria-label="현재 문제 진행도">
              {currentCreateIndex + 1} / {createQuizzes.length}
            </div>
            <button className="quizbook-create-close" onClick={() => runCloseCreateAction(() => onCloseSearch?.())} aria-label="닫기">
              ×
            </button>
          </div>

          <div className="quizbook-create-body">
            <div className="quizbook-create-editor">
              <section className="quizbook-create-panel">
                <div className="quizbook-create-panel-head">
                  <strong>퀴즈 입력</strong>
                  <span>한 문제씩 작성</span>
                </div>
                <div className="quizbook-create-form">
                  <label className="quizbook-create-field quizbook-create-field-wide">
                    <span className="quizbook-create-label-row">
                      <span>정답</span>
                      <button type="button" className="quizbook-create-tip-button" onClick={() => setCreateTipLabel("정답")} aria-label="정답 작성 팁">
                        ?
                      </button>
                    </span>
                    <input
                      value={currentCreateQuiz.answer}
                      onChange={(e) => updateCurrentCreateQuiz({ answer: e.target.value })}
                      placeholder="정답을 입력해주세요"
                    />
                  </label>
                  <label className="quizbook-create-field quizbook-create-field-wide">
                    <span className="quizbook-create-label-row">
                      <span>힌트</span>
                      <button type="button" className="quizbook-create-tip-button" onClick={() => setCreateTipLabel("힌트")} aria-label="힌트 작성 팁">
                        ?
                      </button>
                    </span>
                    <input
                      value={currentCreateQuiz.hint}
                      onChange={(e) => updateCurrentCreateQuiz({ hint: e.target.value })}
                      placeholder="힌트를 입력해주세요"
                    />
                  </label>
                  <label className="quizbook-create-field quizbook-create-field-wide">
                    <span className="quizbook-create-label-row quizbook-create-label-row-wide">
                      <span className="quizbook-create-label-inline">
                        <span>설명</span>
                        <button type="button" className="quizbook-create-tip-button" onClick={() => setCreateTipLabel("설명")} aria-label="설명 작성 팁">
                          ?
                        </button>
                      </span>
                      <button type="button" className={isCreateTtsPlaying ? "quizbook-create-tts-button is-playing" : "quizbook-create-tts-button"} onClick={() => void toggleCreateTts()}>
                        {isCreateTtsPlaying ? "정지" : "미리듣기"}
                      </button>
                    </span>
                    <textarea
                      className="quizbook-create-textarea"
                      value={currentCreateQuiz.explanation}
                      onChange={(e) => updateCurrentCreateQuiz({ explanation: e.target.value })}
                      placeholder="설명을 입력해주세요"
                      rows={4}
                    />
                  </label>
                  <div className="quizbook-create-grid">
                    <label className="quizbook-create-field">
                      <span>카테고리</span>
                      <select
                        value={currentCreateQuiz.category}
                        onChange={(e) => updateCurrentCreateQuiz({ category: e.target.value })}
                      >
                        {CREATE_CATEGORY_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {toKoreanCategoryLabel(option)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="quizbook-create-field">
                      <span className="quizbook-create-label-row">
                        <span>난이도</span>
                        <button type="button" className="quizbook-create-tip-button" onClick={() => setCreateTipLabel("난이도")} aria-label="난이도 작성 팁">
                          ?
                        </button>
                      </span>
                      <select
                        value={currentCreateQuiz.difficulty}
                        onChange={(e) => updateCurrentCreateQuiz({ difficulty: e.target.value })}
                      >
                        {CREATE_DIFFICULTY_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="quizbook-create-field">
                      <span className="quizbook-create-label-row">
                        <span>세부 카테고리</span>
                        <button type="button" className="quizbook-create-tip-button" onClick={() => setCreateTipLabel("세부 카테고리")} aria-label="세부 카테고리 작성 팁">
                          ?
                        </button>
                      </span>
                      <input
                        value={currentCreateQuiz.detailCategory}
                        onChange={(e) => updateCurrentCreateQuiz({ detailCategory: e.target.value })}
                        placeholder="선택 입력"
                      />
                    </label>
                    <label className="quizbook-create-field">
                      <span>시간(초)</span>
                      <input
                        type="number"
                        min={60}
                        value={currentCreateQuiz.playTime}
                        onChange={(e) => updateCurrentCreateQuiz({ playTime: Number(e.target.value) || 60 })}
                      />
                    </label>
                  </div>
                </div>
              </section>

            </div>

            <div className="quizbook-create-actions">
              <div className="quizbook-create-action-row quizbook-create-action-row-nav">
                {currentCreateIndex > 0 && (
                  <button
                    className={visibleCreateNavButtonCount === 1 ? "secondary-button quizbook-create-nav-full" : "secondary-button"}
                    onClick={goToPreviousCreateQuiz}
                  >
                    이전 퀴즈
                  </button>
                )}
                {currentCreateIndex < createQuizzes.length - 1 && (
                  <button
                    className={visibleCreateNavButtonCount === 1 ? "secondary-button quizbook-create-nav-full" : "secondary-button"}
                    onClick={goToNextCreateQuiz}
                  >
                    다음 퀴즈
                  </button>
                )}
              </div>
              <div className="quizbook-create-action-row">
                <button className="secondary-button" onClick={addCreateQuizCard}>
                  추가
                </button>
                {createQuizzes.length > 1 && (
                  <button className="secondary-button" onClick={deleteCurrentCreateQuiz}>
                    삭제
                  </button>
                )}
              </div>
              <button className="primary-button quizbook-create-submit" onClick={() => void openCreateInfoDialog()} disabled={profile.coins < 1000}>
                퀴즈북 제작 (1000 코인)
              </button>
              {draftSavedAt ? <p className="quizbook-create-draft-time">임시저장: {new Date(draftSavedAt).toLocaleString()}</p> : null}
              {busy ? <p className="quizbook-create-busy">{busy}</p> : null}
            </div>
          </div>
        </section>
      ) : null}

      {confirmSaveQuizbook && (
        <ConfirmDialog
          title="퀴즈북 저장"
          description={`'${confirmSaveQuizbook.title}' 퀴즈북을 저장할까요?`}
          confirmLabel="저장"
          onCancel={() => setConfirmSaveQuizbook(null)}
          onConfirm={() => {
            if (savedIds.includes(confirmSaveQuizbook.id)) {
              addInfo("퀴즈북", "이미 담은 퀴즈북입니다.");
              setConfirmSaveQuizbook(null);
              return;
            }
            onToggleSaved(confirmSaveQuizbook.id);
            addInfo("퀴즈북", "퀴즈북을 담았습니다.");
            if (addByIdInput.trim().toUpperCase() === confirmSaveQuizbook.id.toUpperCase()) {
              setAddByIdInput("");
            }
            setConfirmSaveQuizbook(null);
          }}
        />
      )}

      {confirmCreateQuizbook && (
        <ConfirmDialog
          title="퀴즈북 생성"
          description={`'${confirmCreateQuizbook.title}' 퀴즈북을 생성할까요? 1000코인이 차감됩니다.`}
          confirmLabel="생성"
          onCancel={() => setConfirmCreateQuizbook(null)}
          onConfirm={() => {
            const payload = confirmCreateQuizbook;
            setConfirmCreateQuizbook(null);
            void executeCreate(payload);
          }}
        />
      )}

      {showCreateInfoDialog && (
        <QuizbookInfoDialog
          title={title}
          comment={comment}
          tagInput={createTagInput}
          tags={createTags}
          isPublic={isPublic}
          tagError={createTagError}
          onTitleChange={setTitle}
          onCommentChange={setComment}
          onTagInputChange={(value) => {
            setCreateTagInput(value);
            if (createTagError) {
              setCreateTagError("");
            }
          }}
          onAddTag={addCreateTag}
          onRemoveTag={removeCreateTag}
          onPublicChange={setIsPublic}
          onClose={() => {
            setShowCreateInfoDialog(false);
            setCreateTagError("");
          }}
          onConfirm={() => {
            if (!validateCreateInfo()) {
              return;
            }
            setShowCreateInfoDialog(false);
            void handleCreate();
          }}
        />
      )}

      {createTipLabel && (
        <CreateTipDialog
          label={createTipLabel}
          tips={CREATE_TIPS[createTipLabel] ?? []}
          onClose={() => setCreateTipLabel(null)}
        />
      )}

      {detailQuizbook && (
        <QuizbookDetailDialog
          quizbook={detailQuizbook}
          isSaved={savedIds.includes(detailQuizbook.id)}
          onClose={() => setDetailQuizbook(null)}
          onToggleSaved={() => {
            if (!profile.isMember) {
              addInfo("안내", "회원만 저장할 수 있습니다.");
              return;
            }
            if (savedIds.includes(detailQuizbook.id)) {
              addInfo("퀴즈북", "이미 담은 퀴즈북입니다.");
              return;
            }
            onToggleSaved(detailQuizbook.id);
            addInfo("퀴즈북", "퀴즈북을 담았습니다.");
          }}
          onStart={() => {
            onStartQuiz(detailQuizbook);
            setDetailQuizbook(null);
          }}
        />
      )}

      {mode === "making" && draftRestoreCandidate && (
        <ConfirmDialog
          title="임시저장 발견"
          description={`이전에 작성 중인 임시저장이 있습니다. (${new Date(draftRestoreCandidate.savedAt).toLocaleString()}) 이어서 작성할까요?`}
          confirmLabel="이어서 작성"
          cancelLabel="새로 시작"
          onCancel={startNewFromDraft}
          onConfirm={restoreDraft}
        />
      )}
      {confirmDiscardCreate && (
        <ConfirmDialog
          title="작성 중인 내용"
          description="작성 중인 내용을 임시저장할까요?"
          confirmLabel="임시저장"
          cancelLabel="저장 안함"
          closeOnBackdrop={false}
          onCancel={() => {
            const action = pendingCloseCreateActionRef.current;
            pendingCloseCreateActionRef.current = null;
            clearDraft();
            setConfirmDiscardCreate(false);
            action?.();
          }}
          onConfirm={() => {
            const action = pendingCloseCreateActionRef.current;
            pendingCloseCreateActionRef.current = null;
            saveCurrentDraft();
            setConfirmDiscardCreate(false);
            action?.();
          }}
        />
      )}
    </div>
  );
}

export function ProfileTab({
  profile,
  profileStats,
  quizStats,
  totalAchievedCount,
  notifications,
  unreadNotificationCount,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  achievements,
  achTab,
  claimableCount,
  achievementLoading,
  achievementError,
  onRefreshAchievements,
  onOpenQuizbookManager,
  onOpenMyInfo,
  onOpenSettings,
  onOpenAchievements,
  onChangeAchTab,
  onClaim,
  onCoinPurchased,
}: {
  profile: UserProfile;
  profileStats?: { savedCount: number; playedCount: number; solvedCount: number; createdCount: number };
  quizStats?: QuizStats;
  totalAchievedCount: number;
  notifications: AppNotification[];
  unreadNotificationCount: number;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  achievements: AchievementView[];
  achTab: "inProgress" | "claimable" | "completed";
  claimableCount: number;
  achievementLoading: boolean;
  achievementError: string;
  onRefreshAchievements: () => void;
  onOpenQuizbookManager: (target: "saved" | "my") => void;
  onOpenMyInfo: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
  onChangeAchTab: (tab: "inProgress" | "claimable" | "completed") => void;
  onClaim: (id: string) => Promise<void>;
  onCoinPurchased: (coins: number) => Promise<void>;
}) {
  const [showPurchaseDialog, setShowPurchaseDialog] = useState(false);
  const [statsExpanded, setStatsExpanded] = useState(false);
  const totalEncountered = useMemo(
    () => Object.values(quizStats?.category ?? {}).reduce((sum, item) => sum + Number(item.encountered ?? 0), 0),
    [quizStats]
  );
  const totalSolved = useMemo(
    () => Object.values(quizStats?.category ?? {}).reduce((sum, item) => sum + Number(item.solved ?? 0), 0),
    [quizStats]
  );
  const difficultyRows = useMemo(() => {
    const map = quizStats?.difficulty ?? {};
    return DIFFICULTY_ORDER.map((key) => {
      const row = map[key] ?? { encountered: 0, solved: 0 };
      const locked = LOCKED_DIFFICULTIES.has(key) && Number(row.solved ?? 0) <= 0;
      return {
        key,
        label: locked ? "???" : (DIFFICULTY_LABELS[key] ?? key),
        encountered: locked ? 0 : Number(row.encountered ?? 0),
        solved: locked ? 0 : Number(row.solved ?? 0),
        locked,
        color: DIFFICULTY_COLORS[key] ?? "#ff6b6b",
      };
    });
  }, [quizStats]);
  const categoryRows = useMemo(() => {
    const map = quizStats?.category ?? {};
    return CATEGORY_ORDER.map((key) => {
      const row = map[key] ?? { encountered: 0, solved: 0 };
      return {
        key,
        label: CATEGORY_LABELS[key] ?? key,
        encountered: Number(row.encountered ?? 0),
        solved: Number(row.solved ?? 0),
        color: "#ff6b6b",
      };
    });
  }, [quizStats]);
  return (
    <div className="profile-tab-layout">
      <section className="profile-hero">
        <div className="profile-hero-avatar" aria-hidden="true">
          <svg viewBox="0 0 24 24" focusable="false">
            <path
              d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-3.86 0-7 1.79-7 4v1h14v-1c0-2.21-3.14-4-7-4Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <strong>{profile.nickname}</strong>
        <span>
          {profile.isMember ? (
            <>
              <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                <path
                  d="M12 2 4 5v6c0 5 3.41 9.69 8 11 4.59-1.31 8-6 8-11V5Zm-1.2 14.4-3.2-3.2 1.41-1.41 1.79 1.79 4.79-4.79L17 10.2Z"
                  fill="currentColor"
                />
              </svg>
              정회원
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                <path
                  d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-3.86 0-7 1.79-7 4v1h14v-1c0-2.21-3.14-4-7-4Z"
                  fill="currentColor"
                />
              </svg>
              비회원
            </>
          )}
        </span>
      </section>

      <section className="profile-grid2">
        <button className="profile-info-card" onClick={() => setShowPurchaseDialog(true)}>
          <span className="icon coin" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M12 3c-4.97 0-9 1.79-9 4s4.03 4 9 4 9-1.79 9-4-4.03-4-9-4Zm-9 7v4c0 2.21 4.03 4 9 4s9-1.79 9-4v-4c-1.86 1.46-5.24 2.4-9 2.4S4.86 11.46 3 10Zm0 7v1c0 2.21 4.03 4 9 4s9-1.79 9-4v-1c-1.86 1.46-5.24 2.4-9 2.4S4.86 18.46 3 17Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <strong>{profile.coins}</strong>
          <p>보유 코인</p>
          <em>충전하기</em>
        </button>
        <button className="profile-info-card" onClick={onOpenAchievements}>
          <span className="icon achieve" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M18 2H6v3H3v2a4 4 0 0 0 4 4h.08A6 6 0 0 0 11 13.92V17H8v2h8v-2h-3v-3.08A6 6 0 0 0 16.92 11H17a4 4 0 0 0 4-4V5h-3Zm-11 7a2 2 0 0 1-2-2h1v2Zm12-2a2 2 0 0 1-2 2V7h2Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <strong>{totalAchievedCount}개</strong>
          <p>달성한 도전과제</p>
          {claimableCount > 0 ? <em>보상 {claimableCount}</em> : null}
        </button>
        <button className="profile-info-card" onClick={() => onOpenQuizbookManager("saved")}>
          <span className="icon saved" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M6 3h12a1 1 0 0 1 1 1v17l-7-3-7 3V4a1 1 0 0 1 1-1Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <strong>{profileStats?.savedCount ?? 0}개</strong>
          <p>내가 담은 퀴즈북</p>
        </button>
        <button className="profile-info-card" onClick={() => onOpenQuizbookManager("my")}>
          <span className="icon made" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Zm2.5-.5a.5.5 0 0 0 0 1H18V5ZM6 8v10.5a1.5 1.5 0 0 1 .5-.09H18V8Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <strong>{profileStats?.createdCount ?? 0}개</strong>
          <p>만든 퀴즈북</p>
        </button>
      </section>

      <section className="profile-stats-card">
        <div className="profile-stats-head">
          <div className="profile-stats-title">
            <span className="profile-stats-title-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M5 9.5h2v9H5Zm6-4h2v13h-2Zm6 7h2v6h-2Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <h3>퀴즈 통계</h3>
          </div>
          <button className="profile-stats-toggle" onClick={() => setStatsExpanded((prev) => !prev)}>
            <span>{statsExpanded ? "간략히" : "상세보기"}</span>
            <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
              <path
                d={statsExpanded ? "m7 14 5-5 5 5" : "m7 10 5 5 5-5"}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        <div className="profile-stats-accent" aria-hidden="true" />
        <div className="profile-stats-summary-grid">
          <div className="profile-stats-summary-card is-encountered">
            <span className="profile-stats-summary-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M12 4C6.5 4 2.07 7.11 1 12c1.07 4.89 5.5 8 11 8s9.93-3.11 11-8c-1.07-4.89-5.5-8-11-8Zm0 13a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-2.5A2.5 2.5 0 1 0 12 9a2.5 2.5 0 0 0 0 5Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <strong>{totalEncountered}</strong>
            <span className="profile-stats-summary-label">총 조우한 퀴즈</span>
          </div>
          <div className="profile-stats-summary-card is-solved">
            <span className="profile-stats-summary-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M9.55 17.6 4.95 13l1.41-1.41 3.19 3.18 8.09-8.08L19.05 8l-9.5 9.6Z"
                  fill="currentColor"
                />
              </svg>
            </span>
            <strong>{totalSolved}</strong>
            <span className="profile-stats-summary-label">총 해결한 퀴즈</span>
          </div>
        </div>
        {statsExpanded && (
          <div className="profile-stats-detail">
            <h4>난이도별 통계</h4>
            {difficultyRows.map((row) =>
              row.locked ? (
                <div key={`difficulty-${row.key}`} className="profile-stat-row is-locked">
                  <div className="profile-stat-row-label-wrap is-locked">
                    <span className="profile-stat-row-accent is-locked" aria-hidden="true" />
                    <span className="profile-stat-row-help" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path
                          d="M12 18h.01M9.09 9a3 3 0 1 1 5.82 1c0 2-3 2-3 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span className="profile-stat-row-label is-locked">{row.label}</span>
                  </div>
                  <div className="profile-stat-row-locked-badge">
                    <span className="profile-stat-row-locked-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path
                          d="M7 10V8a5 5 0 0 1 10 0v2m-9 0h8a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span className="profile-stat-row-locked-chip">
                      <span className="profile-stat-row-locked-chip-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" focusable="false">
                          <path
                            d="M4 4l16 16m-3.82-3.82A10.93 10.93 0 0 1 12 17C6.5 17 2.07 13.89 1 9c.42-1.91 1.36-3.54 2.67-4.79M9.9 4.24A11.76 11.76 0 0 1 12 4c5.5 0 9.93 3.11 11 8a11.83 11.83 0 0 1-2.17 3.62M14.12 14.12A3 3 0 0 1 9.88 9.88"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                      비공개
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  key={`difficulty-${row.key}`}
                  className="profile-stat-row"
                  style={{ ["--stat-accent" as string]: row.color }}
                >
                  <div className="profile-stat-row-label-wrap">
                    <span className="profile-stat-row-accent" aria-hidden="true" />
                    <span className="profile-stat-row-label" style={{ color: row.color }}>
                      {row.label}
                    </span>
                  </div>
                  <div className="profile-stat-row-metrics">
                    <span className="profile-stat-row-metric">
                      <span className="profile-stat-row-metric-label">조우:</span>
                      <strong className="profile-stat-row-metric-value is-encountered" style={{ color: row.color }}>
                        {row.encountered}
                      </strong>
                    </span>
                    <span className="profile-stat-row-metric">
                      <span className="profile-stat-row-metric-label">해결:</span>
                      <strong className="profile-stat-row-metric-value is-solved">{row.solved}</strong>
                    </span>
                  </div>
                </div>
              )
            )}
            <h4>카테고리별 통계</h4>
            <div className="profile-stat-grid">
              {categoryRows.map((row) => (
                <div key={`category-${row.key}`} className="profile-stat-row is-category">
                  <span className="profile-stat-row-label">{row.label}</span>
                  <div className="profile-stat-row-metrics">
                    <span className="profile-stat-row-metric">
                      <span className="profile-stat-row-metric-label">조우:</span>
                      <strong className="profile-stat-row-metric-value is-encountered" style={{ color: row.color }}>
                        {row.encountered}
                      </strong>
                    </span>
                    <span className="profile-stat-row-metric">
                      <span className="profile-stat-row-metric-label">해결:</span>
                      <strong className="profile-stat-row-metric-value is-solved">{row.solved}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="profile-actions">
        <button className="secondary-button" onClick={onOpenMyInfo}>
          내 정보
        </button>
        <button className="primary-button" onClick={onOpenSettings}>
          설정
        </button>
      </section>

      {showPurchaseDialog && (
        <CoinPurchaseDialog
          onClose={() => setShowPurchaseDialog(false)}
          onPurchased={(coins) => {
            void onCoinPurchased(coins);
          }}
        />
      )}
    </div>
  );
}

function QuizbookDetailDialog({
  quizbook,
  isSaved,
  onClose,
  onToggleSaved,
  onStart,
}: {
  quizbook: Quizbook;
  isSaved: boolean;
  onClose: () => void;
  onToggleSaved: () => void;
  onStart: () => void;
}) {
  const { addInfo } = useNotifications();
  const [isClosing, setIsClosing] = useState(false);

  const closeWithAnimation = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(quizbook.id);
      addInfo("퀴즈북", "ID가 복사되었습니다.");
    } catch {
      // ignore clipboard errors
    }
  };
  return (
    <div className={isClosing ? "modal-backdrop is-closing" : "modal-backdrop"} onClick={closeWithAnimation}>
      <div
        className={isClosing ? "modal-card dialog-card quizbook-detail-dialog is-closing" : "modal-card dialog-card quizbook-detail-dialog"}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header quizbook-detail-header">
          <div className="quizbook-detail-title-wrap">
            <h3>{quizbook.title}</h3>
            <span className="quizbook-detail-accent" aria-hidden="true" />
          </div>
          <button className="quizbook-detail-close" onClick={closeWithAnimation} aria-label="닫기">
            ×
          </button>
        </div>

        <div className="modal-content dialog-body quizbook-detail-body">
          <section className="quizbook-detail-section">
            <h4>제작자</h4>
            <div className="quizbook-detail-panel quizbook-detail-owner-panel">
              <strong>{quizbook.creator || "알 수 없음"}</strong>
            </div>
          </section>

          <div className="quizbook-detail-stats">
            <div className="quizbook-detail-stat-card">
              <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                <path d="M5.75 4.75h12.5a1.75 1.75 0 0 1 1.75 1.75v9.25a1.75 1.75 0 0 1-1.75 1.75H12l-4.25 3v-3H5.75A1.75 1.75 0 0 1 4 15.75V6.5a1.75 1.75 0 0 1 1.75-1.75Z" />
                <path d="M8 9.25h8M8 12h5" />
              </svg>
              <span className="quizbook-detail-stat-value">{quizbook.questionCount}</span>
              <span className="quizbook-detail-stat-label">문제 수</span>
            </div>
            <div className="quizbook-detail-stat-card">
              <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                <circle cx="12" cy="12" r="8" />
                <path d="m10 8 6 4-6 4V8Z" />
              </svg>
              <span className="quizbook-detail-stat-value">{quizbook.playedCount ?? 0}</span>
              <span className="quizbook-detail-stat-label">플레이 수</span>
            </div>
            <div className="quizbook-detail-stat-card">
              <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                <path d="M12 20s-6.5-4.35-8.25-8.1C2.2 8.54 4.02 5 7.7 5c1.83 0 3.08.96 4.3 2.45C13.22 5.96 14.47 5 16.3 5c3.68 0 5.5 3.54 3.95 6.9C18.5 15.65 12 20 12 20Z" />
              </svg>
              <span className="quizbook-detail-stat-value">{quizbook.recommendedCount ?? 0}</span>
              <span className="quizbook-detail-stat-label">추천 수</span>
            </div>
          </div>

          {quizbook.comment ? (
            <section className="quizbook-detail-section">
              <h4>설명</h4>
              <div className="quizbook-detail-panel">
                <p>{quizbook.comment}</p>
              </div>
            </section>
          ) : null}

          {quizbook.tags && quizbook.tags.length > 0 ? (
            <section className="quizbook-detail-section">
              <h4>카테고리</h4>
              <div className="quizbook-detail-tags">
                {quizbook.tags.map((tag) => (
                  <span key={`detail-tag-${quizbook.id}-${tag}`} className="quizbook-detail-chip">
                    #{tag}
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          <section className="quizbook-detail-section">
            <h4>퀴즈북 공유</h4>
            <div className="quizbook-detail-share">
              <div className="quizbook-detail-id">{quizbook.id}</div>
              <button className="primary-button" onClick={() => void copyId()}>
                ID 복사
              </button>
            </div>
          </section>
        </div>

        <div className="dialog-actions">
          <button className="secondary-button" onClick={closeWithAnimation}>닫기</button>
        </div>
      </div>
    </div>
  );
}


function QuizbookInfoDialog({
  title,
  comment,
  tagInput,
  tags,
  isPublic,
  tagError,
  onTitleChange,
  onCommentChange,
  onTagInputChange,
  onAddTag,
  onRemoveTag,
  onPublicChange,
  onClose,
  onConfirm,
}: {
  title: string;
  comment: string;
  tagInput: string;
  tags: string[];
  isPublic: boolean;
  tagError: string;
  onTitleChange: (value: string) => void;
  onCommentChange: (value: string) => void;
  onTagInputChange: (value: string) => void;
  onAddTag: () => void;
  onRemoveTag: (tag: string) => void;
  onPublicChange: (next: boolean) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const [isClosing, setIsClosing] = useState(false);

  const closeWithAnimation = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  return (
    <div className={isClosing ? "modal-backdrop is-closing" : "modal-backdrop"} onClick={closeWithAnimation}>
      <div
        className={isClosing ? "modal-card dialog-card quizbook-info-dialog is-closing" : "modal-card dialog-card quizbook-info-dialog"}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-header quizbook-info-header">
          <div className="quizbook-detail-title-wrap">
            <h3>퀴즈북 정보 입력</h3>
          </div>
          <button className="quizbook-detail-close" onClick={closeWithAnimation} aria-label="닫기">
            ×
          </button>
        </div>

        <div className="modal-content dialog-body quizbook-info-body">
          <section className="quizbook-detail-section">
            <h4>제목</h4>
            <input
              className="quizbook-info-input"
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              placeholder="퀴즈북 제목을 입력하세요"
            />
          </section>

          <section className="quizbook-detail-section">
            <h4>제작자의 한마디</h4>
            <textarea
              className="quizbook-info-input quizbook-info-textarea"
              value={comment}
              onChange={(event) => onCommentChange(event.target.value)}
              placeholder="퀴즈북에 대한 설명을 입력하세요"
              rows={3}
            />
          </section>

          <section className="quizbook-detail-section">
            <h4>해시태그</h4>
            <div className="quizbook-info-tag-row">
              <input
                className="quizbook-info-input"
                value={tagInput}
                onChange={(event) => onTagInputChange(event.target.value)}
                placeholder="태그를 입력하세요"
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  onAddTag();
                }}
              />
              <button className="primary-button quizbook-info-tag-add" onClick={onAddTag}>
                등록
              </button>
            </div>
            {tagError ? <p className="quizbook-info-tag-error">{tagError}</p> : null}
            {tags.length > 0 ? (
              <div className="quizbook-detail-tags">
                {tags.map((tag) => (
                  <span key={`create-tag-${tag}`} className="quizbook-detail-chip quizbook-info-chip">
                    #{tag}
                    <button type="button" onClick={() => onRemoveTag(tag)} aria-label={`${tag} 삭제`}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </section>

          <section className="quizbook-detail-section">
            <h4>공개 여부</h4>
            <div className="quizbook-info-visibility">
              <button
                className={isPublic ? "quizbook-info-visibility-btn is-active" : "quizbook-info-visibility-btn"}
                onClick={() => onPublicChange(true)}
              >
                공개
              </button>
              <button
                className={!isPublic ? "quizbook-info-visibility-btn is-active" : "quizbook-info-visibility-btn"}
                onClick={() => onPublicChange(false)}
              >
                비공개
              </button>
            </div>
          </section>
        </div>

        <div className="dialog-actions quizbook-info-actions">
          <button className="secondary-button" onClick={closeWithAnimation}>취소</button>
          <button className="primary-button" onClick={() => onConfirm()}>완료</button>
        </div>
      </div>
    </div>
  );
}


