import { useUserSession } from "./useUserSession";

export type UserSession = {
  id: string;
  nickname: string;
  isMember: boolean;
};

export function loggedInSession(id: string, nickname: string): UserSession {
  return { id, nickname, isMember: true };
}

export function guestSession(nickname = "guest"): UserSession {
  return { id: "", nickname, isMember: false };
}

export function mapToUserSession(input: {
  userId: string;
  userNickname: string;
  isMember: boolean;
}): UserSession {
  return {
    id: input.userId,
    nickname: input.userNickname,
    isMember: input.isMember,
  };
}

export { useUserSession };
