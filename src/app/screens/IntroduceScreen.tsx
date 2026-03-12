import { useEffect, useMemo, useState } from "react";
import { fetchAppStats, fetchQuizStatsByCategory, fetchQuizStatsByDifficulty } from "../../lib/api/supabaseApi";
import type { CategoryStats } from "../../lib/models/userProfile";

type IntroStats = {
  totalQuizzes: number;
  totalQuizbooks: number;
  totalUsers: number;
  difficultyStats: Record<string, number>;
  categoryStats: Record<string, number>;
};

const difficultyNames: Record<string, string> = {
  normal: "일반",
  expert: "전문가",
  master: "마스터",
  legend: "전설",
  mythic: "신화",
  omega: "오메가",
};

const difficultyColors: Record<string, string> = {
  normal: "#10B981",
  expert: "#3B82F6",
  master: "#8B5CF6",
  legend: "#F59E0B",
  mythic: "#EF4444",
  omega: "#18181B",
};

const categoryNames: Record<string, string> = {
  literature: "문학",
  language: "언어",
  society: "사회",
  economy: "경제",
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

function sectionTitle(text: string) {
  return (
    <div className="intro-section-title">
      <span />
      <h3>{text}</h3>
    </div>
  );
}

export function IntroduceScreen({
  onBack,
  userDifficultyStats = {},
}: {
  onBack: () => void;
  userDifficultyStats?: Record<string, CategoryStats>;
}) {
  const [loading, setLoading] = useState(true);
  const [expandedCategory, setExpandedCategory] = useState(false);
  const [countProgress, setCountProgress] = useState(0);
  const [stats, setStats] = useState<IntroStats>({
    totalQuizzes: 0,
    totalQuizbooks: 0,
    totalUsers: 0,
    difficultyStats: {},
    categoryStats: {},
  });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [base, difficulty, category] = await Promise.all([
          fetchAppStats(),
          fetchQuizStatsByDifficulty(),
          fetchQuizStatsByCategory(),
        ]);
        if (!alive) return;
        setStats({
          totalQuizzes: base.totalQuizzes,
          totalQuizbooks: base.totalQuizbooks,
          totalUsers: base.totalUsers,
          difficultyStats: difficulty,
          categoryStats: category,
        });
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    let frame = 0;
    const start = performance.now();
    const duration = 1500;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCountProgress(eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loading]);

  const totalQuizzes = Math.floor(stats.totalQuizzes * countProgress);
  const totalQuizbooks = Math.floor(stats.totalQuizbooks * countProgress);
  const totalUsers = Math.floor(stats.totalUsers * countProgress);
  const difficultyOrder = ["normal", "expert", "master", "legend", "mythic", "omega"];
  const totalDifficultyCount = Object.values(stats.difficultyStats).reduce((a, b) => a + b, 0) || 1;
  const sortedCategories = useMemo(
    () => Object.entries(stats.categoryStats).sort((a, b) => b[1] - a[1]),
    [stats.categoryStats]
  );
  const shownCategories = expandedCategory ? sortedCategories : sortedCategories.slice(0, 10);
  const maxCategoryCount = sortedCategories[0]?.[1] ?? 1;

  return (
    <section className="introduce-screen" onClick={(event) => event.stopPropagation()}>
      <header className="introduce-hero">
        <div className="introduce-hero-topbar">
          <div />
          <button className="secondary-button introduce-back" onClick={onBack}>
            닫기
          </button>
        </div>
        <div className="introduce-hero-title">
          <strong>상식</strong>
          <strong className="accent">퀴즈</strong>
        </div>
        <p>지식을 넓히는 가장 즐거운 방법</p>
      </header>

      <div className="introduce-content">
        {sectionTitle("숫자로 보는 상식퀴즈")}
        {loading ? (
          <div className="intro-stats-grid">
            <div className="intro-stat-card loading">...</div>
            <div className="intro-stat-card loading">...</div>
            <div className="intro-stat-card loading">...</div>
          </div>
        ) : (
          <div className="intro-stats-grid">
            <div className="intro-stat-card green">
              <span className="icon">❓</span>
              <strong>{totalQuizzes.toLocaleString()}</strong>
              <p>퀴즈</p>
            </div>
            <div className="intro-stat-card blue">
              <span className="icon">📚</span>
              <strong>{totalQuizbooks.toLocaleString()}</strong>
              <p>퀴즈북</p>
            </div>
            <div className="intro-stat-card purple">
              <span className="icon">👥</span>
              <strong>{totalUsers.toLocaleString()}</strong>
              <p>회원</p>
            </div>
          </div>
        )}

        {!loading && Object.keys(stats.difficultyStats).length > 0 && (
          <>
            {sectionTitle("난이도별 퀴즈")}
            <div className="intro-panel">
              {difficultyOrder.map((difficulty) => {
                const count = stats.difficultyStats[difficulty] ?? 0;
                const pct = Math.max(0, Math.min(1, count / totalDifficultyCount));
                const encountered = userDifficultyStats[difficulty]?.encountered ?? 0;
                const hidden =
                  (difficulty === "legend" || difficulty === "mythic" || difficulty === "omega") && encountered === 0;
                const color = hidden ? "#9ca3af" : difficultyColors[difficulty];
                return (
                  <div className="intro-bar-row" key={`difficulty-${difficulty}`}>
                    <span className="label">{hidden ? "???" : difficultyNames[difficulty]}</span>
                    <div className="track">
                      <span className="fill" style={{ width: `${pct * 100}%`, background: color }} />
                    </div>
                    <span className="count">{count}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!loading && sortedCategories.length > 0 && (
          <>
            {sectionTitle("카테고리별 퀴즈")}
            <div className="intro-panel">
              {shownCategories.map(([category, count], idx) => {
                const pct = Math.max(0, Math.min(1, count / maxCategoryCount));
                const rankColor = idx === 0 ? "#F59E0B" : idx === 1 ? "#94A3B8" : idx === 2 ? "#CD7F32" : "#ff6b6b";
                return (
                  <div className="intro-category-row" key={`category-${category}`}>
                    <span className="rank" style={{ color: rankColor }}>
                      {idx + 1}
                    </span>
                    <span className="name">{categoryNames[category] ?? category}</span>
                    <div className="track small">
                      <span className="fill" style={{ width: `${pct * 100}%`, background: rankColor }} />
                    </div>
                    <span className="count small">{count}</span>
                  </div>
                );
              })}
              {sortedCategories.length > 10 && (
                <button className="intro-expand" onClick={() => setExpandedCategory((prev) => !prev)}>
                  {expandedCategory ? "접기" : `모두 보기 (${sortedCategories.length}개)`}
                </button>
              )}
            </div>
          </>
        )}

        {sectionTitle("상식퀴즈 소개")}
        <div className="intro-block-list">
          <article className="intro-block">
            <h4>무한한 퀴즈</h4>
            <p>입문부터 넌센스까지 총 26개 분야, 6개 난이도로 다양한 퀴즈를 즐길 수 있습니다.</p>
          </article>
          <article className="intro-block">
            <h4>친구와 대결</h4>
            <p>멀티플레이 모드로 친구와 실시간 대결을 즐기고 누가 더 빠르고 정확한지 겨뤄보세요.</p>
          </article>
          <article className="intro-block">
            <h4>나만의 퀴즈북</h4>
            <p>직접 퀴즈를 만들고 퀴즈북으로 묶어 공유하세요. 다른 유저의 퀴즈북도 바로 플레이할 수 있습니다.</p>
          </article>
        </div>

        {sectionTitle("즐기는 법")}
        <div className="intro-guide-list">
          <article className="intro-guide">
            <h4>1. 정답 제출 방식</h4>
            <p>완전 일치뿐 아니라 유사한 표현도 정답으로 인식될 수 있습니다.</p>
            <ul>
              <li>"대한민국"과 "한국"은 모두 정답 가능</li>
              <li>영어 대소문자는 구분하지 않음</li>
              <li>복수 정답은 쉼표로 구분 가능</li>
            </ul>
          </article>
          <article className="intro-guide">
            <h4>2. TTS 문제 만들기</h4>
            <p>TTS 문제는 자연스럽게 읽히는 문장으로 작성할수록 플레이 경험이 좋아집니다.</p>
            <ul>
              <li>쉼표로 발화 속도 조절</li>
              <li>숫자와 영어 읽기 방식 점검</li>
              <li>비속어와 민감한 표현은 지양</li>
            </ul>
          </article>
          <article className="intro-guide">
            <h4>3. 멀티플레이 즐기기</h4>
            <p>방 코드를 공유해 친구를 초대하고, 같은 문제를 동시에 풀며 점수를 겨룹니다.</p>
            <ul>
              <li>방 코드 공유 후 참가</li>
              <li>스킵과 힌트는 투표로 진행</li>
            </ul>
          </article>
        </div>

        {sectionTitle("앱 정보")}
        <div className="intro-info">
          <div>
            <span>버전</span>
            <strong>1.0.0</strong>
          </div>
          <div>
            <span>개발</span>
            <strong>상식퀴즈 팀</strong>
          </div>
          <div>
            <span>문의</span>
            <strong>support@quizapp.com</strong>
          </div>
        </div>
      </div>
    </section>
  );
}
