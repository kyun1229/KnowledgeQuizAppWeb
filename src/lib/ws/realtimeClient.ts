type MessageHandler = (payload: unknown) => void;

interface RealtimeClientOptions {
  baseUrl: string;
  onOpen?: (reconnected: boolean) => void;
  onClose?: () => void;
  onError?: (message: string) => void;
  onReconnecting?: (attempt: number, delayMs: number) => void;
  onMessage?: MessageHandler;
}

export class RealtimeClient {
  private socket: WebSocket | null = null;
  private readonly baseUrl: string;
  private readonly onOpen?: (reconnected: boolean) => void;
  private readonly onClose?: () => void;
  private readonly onError?: (message: string) => void;
  private readonly onReconnecting?: (attempt: number, delayMs: number) => void;
  private readonly onMessage?: MessageHandler;
  private pendingMessages: string[] = [];
  private isReady = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private currentRoomId = "";
  private currentUserUid = "";
  private currentAccessToken = "";
  private hasConnectedOnce = false;

  constructor(options: RealtimeClientOptions) {
    this.baseUrl = options.baseUrl;
    this.onOpen = options.onOpen;
    this.onClose = options.onClose;
    this.onError = options.onError;
    this.onReconnecting = options.onReconnecting;
    this.onMessage = options.onMessage;
  }

  connect(roomId: string, userUid: string, accessToken?: string | null): void {
    if (!this.baseUrl) {
      this.onError?.("VITE_WS_BASE_URL 값이 없습니다.");
      return;
    }

    const normalizedToken = accessToken ?? "";
    const isSameSession =
      this.currentRoomId === roomId &&
      this.currentUserUid === userUid &&
      this.currentAccessToken === normalizedToken;
    if (!isSameSession) {
      this.hasConnectedOnce = false;
    }
    this.currentRoomId = roomId;
    this.currentUserUid = userUid;
    this.currentAccessToken = normalizedToken;
    this.clearReconnectTimer();

    if (this.socket) {
      this.disconnect();
    }

    const query = normalizedToken ? `?access_token=${encodeURIComponent(normalizedToken)}` : "";
    const wsUrl = `${this.baseUrl}/${encodeURIComponent(roomId)}/${encodeURIComponent(userUid)}${query}`;
    this.socket = new WebSocket(wsUrl);
    this.isReady = false;

    this.socket.onopen = () => {
      const reconnected = this.hasConnectedOnce || this.reconnectAttempt > 0;
      this.hasConnectedOnce = true;
      this.reconnectAttempt = 0;
      this.onOpen?.(reconnected);
    };

    this.socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as { type?: string };
        if (parsed?.type === "ping") {
          this.sendDirect({ type: "pong" });
          return;
        }
        if (parsed?.type === "connection_ready") {
          this.isReady = true;
          this.flushPendingMessages();
        }
        this.onMessage?.(parsed);
      } catch {
        this.onMessage?.(event.data);
      }
    };

    this.socket.onerror = () => {
      this.onError?.("웹소켓 통신 오류");
    };

    this.socket.onclose = () => {
      this.isReady = false;
      this.onClose?.();
      this.scheduleReconnect();
    };
  }

  send(payload: unknown): void {
    const serialized = JSON.stringify(payload);
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || !this.isReady) {
      this.pendingMessages.push(serialized);
      return;
    }
    this.socket.send(serialized);
  }

  disconnect(): void {
    this.clearReconnectTimer();
    this.pendingMessages = [];
    this.isReady = false;
    this.hasConnectedOnce = false;
    if (!this.socket) {
      return;
    }
    this.socket.onopen = null;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.onerror = null;
    this.socket.close();
    this.socket = null;
  }

  manualReconnect(): void {
    if (!this.currentRoomId || !this.currentUserUid) {
      this.onError?.("재연결에 필요한 room/user 정보가 없습니다.");
      return;
    }
    this.connect(this.currentRoomId, this.currentUserUid, this.currentAccessToken);
  }

  private flushPendingMessages(): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    for (const message of this.pendingMessages) {
      this.socket.send(message);
    }
    this.pendingMessages = [];
  }

  private scheduleReconnect(): void {
    if (!this.currentRoomId || !this.currentUserUid) {
      return;
    }
    this.clearReconnectTimer();
    this.reconnectAttempt += 1;
    const delayMs = Math.min(1000 * this.reconnectAttempt, 5000);
    this.onReconnecting?.(this.reconnectAttempt, delayMs);
    this.reconnectTimer = setTimeout(() => {
      this.connect(this.currentRoomId, this.currentUserUid, this.currentAccessToken);
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendDirect(payload: unknown): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return;
    }
    this.socket.send(JSON.stringify(payload));
  }
}
