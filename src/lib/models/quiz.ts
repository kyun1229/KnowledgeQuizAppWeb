import { Category, Difficulty } from "./enums";

export interface Quiz {
  id?: string;
  answer: string[];
  hint: string[];
  category: Category;
  detailCategory?: string;
  playTime: number;
  explanation: string;
  difficulty: Difficulty;
  qbid?: string;
}

export function parseQuiz(row: Record<string, unknown>): Quiz {
  return {
    id: row.id ? String(row.id) : undefined,
    answer: String(row.answer ?? "").split("|"),
    hint: String(row.hint ?? "").split("|"),
    category: (String(row.category ?? "knowledge") as Category),
    detailCategory: row.detail_category ? String(row.detail_category) : undefined,
    playTime: Number(row.play_time ?? 60),
    explanation: String(row.explanation ?? ""),
    difficulty: (String(row.difficulty ?? "normal") as Difficulty),
    qbid: row.qbid ? String(row.qbid) : undefined,
  };
}

export function quizToRow(quiz: Quiz): Record<string, unknown> {
  return {
    id: quiz.id,
    answer: quiz.answer.join("|"),
    hint: quiz.hint.join("|"),
    category: quiz.category,
    detail_category: quiz.detailCategory,
    play_time: quiz.playTime,
    explanation: quiz.explanation,
    difficulty: quiz.difficulty,
    qbid: quiz.qbid,
  };
}
