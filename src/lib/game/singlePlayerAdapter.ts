import type { Quiz } from "../models/quiz";

export type SinglePlayState = {
  index: number;
  quizzes: Quiz[];
  solved: string[];
  correctCount: number;
};

export function createSinglePlayerInitialState(quizzes: Quiz[]): SinglePlayState {
  return {
    index: 0,
    quizzes,
    solved: [],
    correctCount: 0,
  };
}

export function applySingleAnswer(
  state: SinglePlayState,
  quizId: string,
  correct: boolean
): SinglePlayState {
  const solved = correct && quizId ? Array.from(new Set([...state.solved, quizId])) : state.solved;
  return {
    ...state,
    solved,
    correctCount: state.correctCount + (correct ? 1 : 0),
  };
}
