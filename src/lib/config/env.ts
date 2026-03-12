const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
const rawWsBaseUrl = import.meta.env.VITE_WS_BASE_URL as string | undefined;

function runtimeFallbackApiBaseUrl(): string {
  if (typeof window === "undefined") return "http://localhost:8000";
  const { origin, hostname } = window.location;
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return "http://localhost:8000";
  }
  return origin;
}

function trimSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

function deriveWsBaseUrl(apiBaseUrl: string): string {
  const normalized = trimSlash(apiBaseUrl);
  if (normalized.startsWith("https://")) {
    return `${normalized.replace("https://", "wss://")}/ws`;
  }
  if (normalized.startsWith("http://")) {
    return `${normalized.replace("http://", "ws://")}/ws`;
  }
  return `${normalized}/ws`;
}

export const apiBaseUrl = trimSlash(rawApiBaseUrl ?? runtimeFallbackApiBaseUrl());
export const wsBaseUrl = trimSlash(rawWsBaseUrl ?? deriveWsBaseUrl(apiBaseUrl));
