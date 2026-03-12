import { dispatchMultiCommand, type MultiCommand } from "./multiPlayerAdapter";
import { applySingleAnswer, createSinglePlayerInitialState, type SinglePlayState } from "./singlePlayerAdapter";
import type { Quiz } from "../models/quiz";

export function createGameAdapter(mode: "solo" | "multi") {
  if (mode === "multi") {
    return {
      send: (command: MultiCommand) => dispatchMultiCommand(command),
    };
  }

  return {
    createState: (quizzes: Quiz[]): SinglePlayState => createSinglePlayerInitialState(quizzes),
    applyAnswer: (state: SinglePlayState, quizId: string, correct: boolean) =>
      applySingleAnswer(state, quizId, correct),
  };
}
