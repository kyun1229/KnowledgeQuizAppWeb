export type QuizbookDraft = {
  title: string;
  category: string;
  difficulty: string;
  count: number;
  comment: string;
  tags: string[];
  isPublic: boolean;
  quizzes?: Array<{
    answer: string;
    hint: string;
    explanation: string;
    category: string;
    difficulty: string;
    detailCategory: string;
    playTime: number;
  }>;
  currentIndex?: number;
  savedAt: string;
};

const DRAFT_KEY = "kqa-quizbook-draft";

function normalizeDraft(input: unknown): QuizbookDraft | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const title = String(raw.title ?? "").trim();
  const category = String(raw.category ?? "상식").trim() || "상식";
  const difficulty = String(raw.difficulty ?? "일반").trim() || "일반";
  const countValue = Number(raw.count ?? 20);
  const count = Number.isFinite(countValue) ? Math.max(1, Math.min(100, Math.floor(countValue))) : 20;
  const comment = String(raw.comment ?? "").trim();
  const tags = Array.isArray(raw.tags) ? raw.tags.map((item) => String(item).trim()).filter(Boolean) : [];
  const isPublic = Boolean(raw.isPublic ?? true);
  const quizzes = Array.isArray(raw.quizzes)
    ? raw.quizzes.map((item) => {
        const quiz = item as Record<string, unknown>;
        return {
          answer: String(quiz.answer ?? "").trim(),
          hint: String(quiz.hint ?? "").trim(),
          explanation: String(quiz.explanation ?? "").trim(),
          category: String(quiz.category ?? "knowledge").trim() || "knowledge",
          difficulty: String(quiz.difficulty ?? "normal").trim() || "normal",
          detailCategory: String(quiz.detailCategory ?? "").trim(),
          playTime: Math.max(1, Number(quiz.playTime ?? 60) || 60),
        };
      })
    : undefined;
  const currentIndexValue = Number(raw.currentIndex ?? 0);
  const currentIndex = Number.isFinite(currentIndexValue) ? Math.max(0, Math.floor(currentIndexValue)) : 0;
  const savedAtRaw = String(raw.savedAt ?? "");
  const savedAt = savedAtRaw || new Date().toISOString();
  return { title, category, difficulty, count, comment, tags, isPublic, quizzes, currentIndex, savedAt };
}

export function saveQuizbookDraft(draft: Omit<QuizbookDraft, "savedAt">): void {
  const payload: QuizbookDraft = {
    ...draft,
    savedAt: new Date().toISOString(),
  };
  localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
}

export function loadQuizbookDraft(): QuizbookDraft | null {
  const value = localStorage.getItem(DRAFT_KEY);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return normalizeDraft(parsed);
  } catch {
    return null;
  }
}

export function deleteQuizbookDraft(): void {
  localStorage.removeItem(DRAFT_KEY);
}

export function hasQuizbookDraft(): boolean {
  return Boolean(localStorage.getItem(DRAFT_KEY));
}
