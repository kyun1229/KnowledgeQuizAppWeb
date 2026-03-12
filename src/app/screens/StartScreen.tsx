import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAppStats } from "../../lib/api/supabaseApi";
import { SoundEffect, audioManager } from "../../lib/function/audioManager";

const MOTIVATIONAL_MESSAGES = [
  "오늘도 상식을 알아보세요",
  "새로운 지식과 만나보세요",
  "매일 조금씩 성장하는 즐거움",
  "배우는 기쁨이 일상을 바꿉니다",
  "배움에는 끝이 없습니다",
  "지식은 오늘도 힘이 됩니다",
  "퀴즈로 실력을 키워보세요",
  "가볍게 배우는 좋은 시간",
];

const CATEGORY_LINES = [
  "문학 언어 사회 경제 역사 과학 수학 컴퓨터 공학 의학 농업 스포츠",
  "예술 음악 패션 뷰티 게임 만화 드라마 영화 방송 세계 음식 기념일 행사",
  "넌센스 관용표현 우주 인물 지리 정치 법 질병 인체",
  "시사 문화 트렌드 명대사 가사 한국사 세계사 천문학 헌법 판례",
];

const WORD_DELAY_MS = 700;
const MESSAGE_INTERVAL_MS = 6000;
const MESSAGE_FADEOUT_MS = 800;
const BASE_MARQUEE_DURATION_SEC = 28;
const BASE_MARQUEE_SPEED_PX_PER_SEC = 40.8;
const MARQUEE_SPEEDUP_PER_ROW = 0.08;

export function StartScreen({ onStart }: { onStart: () => void }) {
  const [titleEntered, setTitleEntered] = useState(false);
  const [contentVisible, setContentVisible] = useState(false);
  const [messageIndex, setMessageIndex] = useState(() => Math.floor(Math.random() * MOTIVATIONAL_MESSAGES.length));
  const [wordFlowStarted, setWordFlowStarted] = useState(false);
  const [visibleWordCount, setVisibleWordCount] = useState(0);
  const [wordsFadingOut, setWordsFadingOut] = useState(false);
  const [totalQuizzes, setTotalQuizzes] = useState(0);
  const [countUpValue, setCountUpValue] = useState(0);
  const [marqueeDurationsSec, setMarqueeDurationsSec] = useState<number[]>([]);
  const marqueeTrackRefs = useRef<Array<HTMLDivElement | null>>([]);
  const words = useMemo(() => MOTIVATIONAL_MESSAGES[messageIndex].split(" "), [messageIndex]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const stats = await fetchAppStats();
      if (!mounted) return;
      setTotalQuizzes(Math.max(0, stats.totalQuizzes));
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const titleTimer = window.setTimeout(() => setTitleEntered(true), 200);
    const contentTimer = window.setTimeout(() => setContentVisible(true), 600);
    const wordStartTimer = window.setTimeout(() => setWordFlowStarted(true), 2800);
    return () => {
      window.clearTimeout(titleTimer);
      window.clearTimeout(contentTimer);
      window.clearTimeout(wordStartTimer);
    };
  }, []);

  useEffect(() => {
    setCountUpValue(0);
    if (totalQuizzes <= 0) return;

    const durationMs = 1500;
    const startedAt = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / durationMs);
      const eased = 1 - (1 - progress) * (1 - progress);
      setCountUpValue(Math.floor(totalQuizzes * eased));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [totalQuizzes]);

  useEffect(() => {
    const computeDurations = () => {
      const next = CATEGORY_LINES.map((_, index) => {
        const trackEl = marqueeTrackRefs.current[index];
        if (!trackEl) {
          return BASE_MARQUEE_DURATION_SEC * Math.pow(1 - MARQUEE_SPEEDUP_PER_ROW, index);
        }
        // Track has 3 identical items and moves by 33.333%, so one cycle is one-third width.
        const travelDistancePx = trackEl.scrollWidth / 3;
        const targetSpeedPxPerSec = BASE_MARQUEE_SPEED_PX_PER_SEC * Math.pow(1 + MARQUEE_SPEEDUP_PER_ROW, index);
        return travelDistancePx / Math.max(1, targetSpeedPxPerSec);
      });
      setMarqueeDurationsSec(next);
    };

    const rafId = window.requestAnimationFrame(computeDurations);
    const observer = new ResizeObserver(computeDurations);
    marqueeTrackRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    window.addEventListener("resize", computeDurations);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener("resize", computeDurations);
    };
  }, []);

  useEffect(() => {
    if (!wordFlowStarted) return;

    setVisibleWordCount(0);
    setWordsFadingOut(false);

    const timeoutIds: number[] = [];
    let cancelled = false;

    words.forEach((_, index) => {
      const id = window.setTimeout(() => {
        if (cancelled) return;
        setVisibleWordCount(index + 1);
      }, WORD_DELAY_MS * (index + 1));
      timeoutIds.push(id);
    });

    const messageVisibleMs = WORD_DELAY_MS * words.length + MESSAGE_INTERVAL_MS;
    const fadeOutId = window.setTimeout(() => {
      if (cancelled) return;
      setWordsFadingOut(true);
    }, messageVisibleMs);
    timeoutIds.push(fadeOutId);

    const nextMessageId = window.setTimeout(() => {
      if (cancelled) return;
      setMessageIndex((prev) => (prev + 1) % MOTIVATIONAL_MESSAGES.length);
    }, messageVisibleMs + MESSAGE_FADEOUT_MS);
    timeoutIds.push(nextMessageId);

    return () => {
      cancelled = true;
      timeoutIds.forEach((id) => window.clearTimeout(id));
    };
  }, [wordFlowStarted, messageIndex, words.length]);

  const handleStart = () => {
    audioManager.unlockForUserGesture();
    audioManager.playSfx(SoundEffect.Click);
    onStart();
  };

  return (
    <section className="hero-shell start-screen">
      <div className="start-stage">
        <header className={titleEntered ? "start-title-wrap entered" : "start-title-wrap"}>
          <div className="start-title-floating">
            <h1 className="start-title">상식퀴즈</h1>
            <div className="start-title-line" />
          </div>
        </header>

        <section className={contentVisible ? "start-message-wrap visible" : "start-message-wrap"}>
          <div className={wordsFadingOut ? "start-message-words fade-out" : "start-message-words"}>
            {words.map((word, index) => (
              <span
                key={`${messageIndex}-${index}-${word}`}
                className={index < visibleWordCount ? "start-word visible" : "start-word"}
                style={{ animationDelay: `${-index * 120}ms` }}
              >
                {word}
              </span>
            ))}
          </div>
          <p className="start-count">
            총 <strong>{countUpValue}</strong>개의 퀴즈
          </p>
        </section>

        <section className={contentVisible ? "start-buttons-wrap visible" : "start-buttons-wrap"}>
          <button className="start-main-button" onClick={handleStart}>
            시작하기
            <span className="start-main-button-shimmer" />
          </button>
        </section>

        <section className="start-marquee">
          {CATEGORY_LINES.map((line, index) => (
            <div key={`${line}-${index}`} className="start-marquee-row">
              <div
                ref={(element) => {
                  marqueeTrackRefs.current[index] = element;
                }}
                className="start-marquee-track"
                style={{
                  animationDuration: `${(marqueeDurationsSec[index] ?? BASE_MARQUEE_DURATION_SEC).toFixed(2)}s`,
                }}
              >
                <span className="start-marquee-item">{line}</span>
                <span className="start-marquee-item">{line}</span>
                <span className="start-marquee-item">{line}</span>
              </div>
            </div>
          ))}
        </section>
      </div>
    </section>
  );
}
