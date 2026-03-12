import { buildAuthHeaders } from "../auth/sessionAuth";

export class ApiError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") {
    return fallback;
  }

  const obj = payload as Record<string, unknown>;
  const message = obj.message;
  if (typeof message === "string" && message.length > 0) {
    return message;
  }

  const detail = obj.detail;
  if (typeof detail === "string" && detail.length > 0) {
    return detail;
  }
  if (detail && typeof detail === "object") {
    const detailObj = detail as Record<string, unknown>;
    const detailMessage = detailObj.message;
    if (typeof detailMessage === "string" && detailMessage.length > 0) {
      return detailMessage;
    }
  }

  return fallback;
}

export async function requestJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<T> {
  const headers = await buildAuthHeaders(init?.headers);
  const response = await fetch(input, { ...init, headers });
  const fallbackMessage = `요청 처리에 실패했습니다. (${response.status})`;

  let parsedBody: unknown = null;
  const text = await response.text();
  if (text.length > 0) {
    try {
      parsedBody = JSON.parse(text);
    } catch {
      parsedBody = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof parsedBody === "string"
        ? parsedBody
        : extractErrorMessage(parsedBody, fallbackMessage);
    throw new ApiError(message, response.status);
  }

  return parsedBody as T;
}
