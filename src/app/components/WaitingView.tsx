import type { RoomSession } from "../../lib/api/roomApi";

interface WaitingViewProps {
  session: RoomSession;
  isHost: boolean;
  isConnected: boolean;
  isRefreshing: boolean;
  onRefreshMembers: () => void;
  onStartGame: () => void;
  onReconnect: () => void;
  onBackToLobby: () => void;
}

export function WaitingView(props: WaitingViewProps) {
  const { session, isHost, isConnected, isRefreshing, onRefreshMembers, onStartGame, onReconnect, onBackToLobby } =
    props;

  return (
    <section className="room-info">
      <h2>대기 화면</h2>
      <p>
        방 이름: <strong>{session.roomName}</strong>
      </p>
      <p>
        방 코드: <strong>{session.roomCode}</strong>
      </p>
      <p>
        방 ID: <strong>{session.roomId}</strong>
      </p>
      <p>
        방장: <strong>{session.hostName}</strong>
      </p>

      <div className="button-row">
        <button type="button" onClick={onRefreshMembers} disabled={isRefreshing} aria-busy={isRefreshing}>
          {isRefreshing ? "동기화 중..." : "참가자 동기화"}
        </button>
        <button type="button" onClick={onStartGame} disabled={!isHost || !isConnected}>
          게임 시작
        </button>
        <button type="button" onClick={onReconnect}>
          WS 재연결
        </button>
        <button type="button" onClick={onBackToLobby}>
          나가기
        </button>
      </div>

      {!isHost && <p className="hint-text">방장이 게임 시작을 누르면 자동으로 게임 화면으로 이동합니다.</p>}

      <ul className="member-list" aria-label="참가자 목록">
        {session.members.map((member) => (
          <li key={member}>{member}</li>
        ))}
      </ul>
    </section>
  );
}
