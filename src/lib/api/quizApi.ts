import { apiBaseUrl } from "../config/env";
import { requestJson } from "./httpClient";
import type { Quiz } from "../models/quiz";
import { parseQuiz } from "../models/quiz";

export type CheckAnswerResult = "correct" | "wrong";
export type VoteResult = "voted" | "ignored";

interface CheckAnswerResponse {
  result: CheckAnswerResult;
}

interface VoteResponse {
  result: VoteResult;
  reason?: string;
  current_count?: number;
  target?: number;
}

interface VoteProgressResponse {
  result: string;
  skip_count?: number;
  skip_count_target?: number;
  hint_count?: number;
  hint_count_target?: number;
}

export async function fetchRoomQuizzes(roomId: string): Promise<Quiz[]> {
  const rows = await requestJson<Array<Record<string, unknown>>>(`${apiBaseUrl}/quiz/fetch/${encodeURIComponent(roomId)}`);
  return rows.map((row) => parseQuiz(row));
}

export async function checkAnswer(input: {
  roomId: string;
  userUid: string;
  inputAnswer: string;
}): Promise<CheckAnswerResult> {
  const response = await requestJson<CheckAnswerResponse>(`${apiBaseUrl}/quiz/check`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      room_id: input.roomId,
      user_uid: input.userUid,
      input_answer: input.inputAnswer
    })
  });
  return response.result;
}

export async function voteSkip(input: {
  roomId: string;
  userUid: string;
}): Promise<VoteResponse> {
  return requestJson<VoteResponse>(`${apiBaseUrl}/quiz/vote/skip`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      room_id: input.roomId,
      user_uid: input.userUid
    })
  });
}

export async function voteHint(input: {
  roomId: string;
  userUid: string;
}): Promise<VoteResponse> {
  return requestJson<VoteResponse>(`${apiBaseUrl}/quiz/vote/hint`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      room_id: input.roomId,
      user_uid: input.userUid
    })
  });
}

export async function fetchSkipProgress(roomId: string): Promise<{ count: number; target: number }> {
  const response = await requestJson<VoteProgressResponse>(`${apiBaseUrl}/quiz/vote/skip/count?room_id=${encodeURIComponent(roomId)}`);
  return {
    count: Math.max(0, Number(response.skip_count ?? 0)),
    target: Math.max(0, Number(response.skip_count_target ?? 0)),
  };
}

export async function fetchHintProgress(roomId: string): Promise<{ count: number; target: number }> {
  const response = await requestJson<VoteProgressResponse>(`${apiBaseUrl}/quiz/vote/hint/count?room_id=${encodeURIComponent(roomId)}`);
  return {
    count: Math.max(0, Number(response.hint_count ?? 0)),
    target: Math.max(0, Number(response.hint_count_target ?? 0)),
  };
}
