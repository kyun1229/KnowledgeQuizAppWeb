import type { FormEvent } from "react";

interface LobbyViewProps {
  userName: string;
  roomName: string;
  joinCode: string;
  isJoining: boolean;
  isCreating: boolean;
  onUserNameChange: (value: string) => void;
  onRoomNameChange: (value: string) => void;
  onJoinCodeChange: (value: string) => void;
  onJoinSubmit: (event: FormEvent) => void;
  onCreateSubmit: (event: FormEvent) => void;
}

export function LobbyView(props: LobbyViewProps) {
  const {
    userName,
    roomName,
    joinCode,
    isJoining,
    isCreating,
    onUserNameChange,
    onRoomNameChange,
    onJoinCodeChange,
    onJoinSubmit,
    onCreateSubmit,
  } = props;

  return (
    <>
      <div className="lobby-header">
        <h2 className="lobby-title">같이하기</h2>
        <p className="lobby-subtitle">친구와 실시간 멀티플레이 퀴즈를 즐겨보세요.</p>
      </div>

      <label className="field lobby-nickname">
        <span>닉네임</span>
        <input
          value={userName}
          onChange={(event) => onUserNameChange(event.target.value)}
          placeholder="플레이어 이름"
          aria-label="닉네임 입력"
        />
      </label>

      <div className="stack-grid">
        <form className="panel glow-blue" onSubmit={onJoinSubmit}>
          <div className="panel-head">
            <span className="panel-icon blue">참가</span>
            <h3>방 참가</h3>
          </div>
          <label className="field">
            <span>방 코드</span>
            <input
              value={joinCode}
              onChange={(event) => onJoinCodeChange(event.target.value)}
              placeholder="ROOM01"
              aria-label="참가 방 코드 입력"
            />
          </label>
          <button type="submit" disabled={isJoining} className="btn-blue" aria-busy={isJoining}>
            {isJoining ? "참가 중..." : "참가하기"}
          </button>
        </form>

        <form className="panel glow-red" onSubmit={onCreateSubmit}>
          <div className="panel-head">
            <span className="panel-icon red">생성</span>
            <h3>방 생성</h3>
          </div>
          <label className="field">
            <span>방 이름</span>
            <input
              value={roomName}
              onChange={(event) => onRoomNameChange(event.target.value)}
              placeholder="지식 퀴즈방"
              aria-label="생성 방 이름 입력"
            />
          </label>
          <button type="submit" disabled={isCreating} className="btn-red" aria-busy={isCreating}>
            {isCreating ? "생성 중..." : "생성하기"}
          </button>
        </form>
      </div>
    </>
  );
}
