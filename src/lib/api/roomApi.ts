import { apiBaseUrl } from "../config/env";
import { requestJson } from "./httpClient";

export interface CreateRoomInput {
  hostName: string;
  hostUid: string;
  roomName: string;
  roomCode?: string;
}

export interface CreateRoomResponse {
  room_id: string;
  host_name: string;
  room_name: string;
  room_code?: string;
}

export interface JoinRoomInput {
  roomCode: string;
  userName: string;
  userUid: string;
}

export interface JoinRoomResponse {
  room_id: string;
  room_name: string;
  host_name: string;
  members: string[];
  qbid: string;
  qb_title: string;
}

interface WaitingUsersResponse {
  users: string[];
}

interface PlayingUsersResponse {
  users: Array<{
    name: string;
    score: number;
  }>;
}

interface LeaveRoomResponse {
  left: boolean;
  room_deleted: boolean;
}

export interface RoomSession {
  roomId: string;
  roomCode: string;
  roomName: string;
  hostName: string;
  members: string[];
  isHost: boolean;
  qbid?: string;
  qbTitle?: string;
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

export async function createRoom(input: CreateRoomInput): Promise<RoomSession> {
  const normalizedCode = input.roomCode ? normalizeRoomCode(input.roomCode) : undefined;

  const payload: Record<string, string> = {
    host_name: input.hostName,
    host_uid: input.hostUid,
    room_name: input.roomName
  };
  if (normalizedCode) {
    payload.room_code = normalizedCode;
  }

  const result = await requestJson<CreateRoomResponse>(`${apiBaseUrl}/rooms`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const members = await fetchWaitingUsers(result.room_id);
  return {
    roomId: result.room_id,
    roomCode: result.room_code ?? normalizedCode ?? "",
    roomName: result.room_name,
    hostName: result.host_name,
    members,
    isHost: true
  };
}

export async function joinRoom(input: JoinRoomInput): Promise<RoomSession> {
  const normalizedCode = normalizeRoomCode(input.roomCode);
  const result = await requestJson<JoinRoomResponse>(`${apiBaseUrl}/rooms/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      room_code: normalizedCode,
      user_name: input.userName,
      user_uid: input.userUid
    })
  });

  return {
    roomId: result.room_id,
    roomCode: normalizedCode,
    roomName: result.room_name,
    hostName: result.host_name,
    members: [...result.members].sort((a, b) => a.localeCompare(b)),
    isHost: false,
    qbid: result.qbid,
    qbTitle: result.qb_title
  };
}

export async function fetchWaitingUsers(roomId: string): Promise<string[]> {
  const result = await requestJson<WaitingUsersResponse>(
    `${apiBaseUrl}/rooms/${roomId}/users/waiting`
  );
  return [...result.users].sort((a, b) => a.localeCompare(b));
}

export async function fetchPlayingUsers(
  roomId: string
): Promise<Array<{ name: string; score: number }>> {
  const result = await requestJson<PlayingUsersResponse>(
    `${apiBaseUrl}/rooms/${roomId}/users/playing`
  );
  return [...result.users].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export async function leaveRoom(roomId: string, userUid: string): Promise<LeaveRoomResponse> {
  return requestJson<LeaveRoomResponse>(`${apiBaseUrl}/rooms/${roomId}/leave`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_uid: userUid }),
  });
}
