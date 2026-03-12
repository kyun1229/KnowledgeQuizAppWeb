export type GamePhase = "lobby" | "playing" | "ended";

export interface QuizPayload {
  id?: string;
  category?: string;
  detail_category?: string;
  difficulty?: string;
  hint?: string;
  explanation?: string;
  answer?: string;
  play_time?: number;
}

export interface RankedScore {
  name: string;
  score: number;
}

export interface ResultStats {
  questionsSeen: number;
  answerAttempts: number;
  correctAnswers: number;
  accuracyPercent: number;
  skipVotesCast: number;
  hintVotesCast: number;
}
