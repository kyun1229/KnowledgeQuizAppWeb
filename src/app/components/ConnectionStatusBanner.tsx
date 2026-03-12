export function ConnectionStatusBanner({
  connected,
  retrying,
  onReconnect,
}: {
  connected: boolean;
  retrying?: boolean;
  onReconnect?: () => void;
}) {
  if (connected && !retrying) return null;

  return (
    <div className={`connection-banner ${connected ? "warn" : "error"}`}>
      <span>{connected ? "서버 동기화 중..." : "연결이 끊겼습니다."}</span>
      {!connected && onReconnect && (
        <button className="secondary-button" onClick={onReconnect}>
          재연결
        </button>
      )}
    </div>
  );
}
