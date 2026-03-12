type QuizbookItem = {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  questionCount: number;
  official: boolean;
  certified?: boolean;
  creator?: string;
  playedCount?: number;
  recommendedCount?: number;
  tags?: string[];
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
  fashionbeauty: "패션/뷰티",
  game: "게임",
  cartoon: "만화",
  drama: "드라마",
  film: "영화",
  broadcasting: "방송",
  world: "세계",
  food: "음식",
  anniversaryevent: "기념일/행사",
  knowledge: "상식",
  nonsense: "넌센스",
  idioms: "관용표현",
};

const DIFFICULTY_LABELS: Record<string, string> = {
  easy: "쉬움",
  normal: "일반",
  medium: "일반",
  hard: "어려움",
  expert: "전문가",
  master: "마스터",
  legend: "전설",
  mythic: "신화",
  omega: "오메가",
  mixed: "혼합",
};

function normalizeLabel(value?: string): string {
  return String(value ?? "").trim().toLowerCase();
}

function toCategoryLabel(value?: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return CATEGORY_LABELS[normalizeLabel(raw)] ?? raw;
}

function toDifficultyLabel(value?: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return DIFFICULTY_LABELS[normalizeLabel(raw)] ?? raw;
}

function shouldHideCategory(value?: string): boolean {
  const raw = normalizeLabel(value);
  return !raw || raw === "상식" || raw === "knowledge";
}

function shouldHideDifficulty(value?: string): boolean {
  const raw = normalizeLabel(value);
  return !raw || raw === "일반" || raw === "normal" || raw === "medium";
}

export function QuizbookList({
  items,
  savedIds,
  onOpenDetail,
  onToggleSaved,
  canSave,
}: {
  items: QuizbookItem[];
  savedIds: string[];
  onOpenDetail: (quizbook: QuizbookItem) => void;
  onToggleSaved: (quizbook: QuizbookItem) => void;
  canSave: boolean;
}) {
  if (items.length === 0) return <p>퀴즈북이 없습니다.</p>;

  return (
    <>
      {items.map((quizbook) => {
        const categoryLabel = toCategoryLabel(quizbook.category);

        return (
          <div key={quizbook.id} className="quizbook-card">
            <div className="quizbook-card-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" focusable="false">
                <path
                  d="M6 4.75A2.75 2.75 0 0 1 8.75 2h8.5A2.75 2.75 0 0 1 20 4.75v13.5A1.75 1.75 0 0 1 18.25 20H8.5A4.5 4.5 0 0 0 6 20.76V4.75Zm2.75-1.25c-.69 0-1.25.56-1.25 1.25v11.6A5.95 5.95 0 0 1 8.5 16h9.75a.25.25 0 0 0 .25-.25V4.75c0-.69-.56-1.25-1.25-1.25h-8.5ZM8.5 17.5a3 3 0 0 0 0 6h9.75A1.75 1.75 0 0 0 20 21.75V19.4c-.49.38-1.11.6-1.75.6H8.5a1.5 1.5 0 0 1 0-3Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            <button className="quizbook-main" onClick={() => onOpenDetail(quizbook)}>
              <div className="quizbook-head">
                <strong>{quizbook.title}</strong>
                {quizbook.official && <span className="official-badge">공식</span>}
                {quizbook.certified && !quizbook.official && <span className="official-badge certified-badge">인증</span>}
              </div>

              <div className="quizbook-meta-row">
                <span className="quizbook-meta-item">
                  <svg viewBox="0 0 24 24" focusable="false">
                    <path
                      d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.42 0-8 2.01-8 4.5V20h16v-1.5c0-2.49-3.58-4.5-8-4.5Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span>{quizbook.creator || "작성자 없음"}</span>
                </span>
              </div>

              <p className="quizbook-subline">
                {!shouldHideCategory(categoryLabel) ? <span className="quizbook-category-chip">#{categoryLabel}</span> : "\u00A0"}
              </p>
            </button>

            <button className="quizbook-card-save" disabled={!canSave} onClick={() => onToggleSaved(quizbook)} aria-label="퀴즈북 담기">
              담기
            </button>
          </div>
        );
      })}
    </>
  );
}
