type WaitingUser = string;
type RankedUser = { name: string; score: number };
type UserListMode = "waiting" | "playing" | "result";

export function UserListDialog({
  mode,
  waitingUsers,
  rankedUsers,
  hostName,
  currentUserName,
  onClose,
}: {
  mode: UserListMode;
  waitingUsers: WaitingUser[];
  rankedUsers: RankedUser[];
  hostName?: string;
  currentUserName?: string;
  onClose: () => void;
}) {
  const title =
    mode === "result" ? "최종 결과" : mode === "playing" ? "참가자 현황" : "대기 중인 유저";

  const sortedWaiting = [...waitingUsers].sort((a, b) => {
    if (hostName && a === hostName) return -1;
    if (hostName && b === hostName) return 1;
    return a.localeCompare(b);
  });

  const myRankIndex = rankedUsers.findIndex((item) => item.name === currentUserName);
  const myRank = myRankIndex >= 0 ? myRankIndex + 1 : 0;
  const myScore = myRankIndex >= 0 ? rankedUsers[myRankIndex].score : 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dialog-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
        </div>
        <div className="modal-content dialog-body">

          {mode === "waiting" && (
            <div className="message-box">
              {sortedWaiting.length === 0 ? (
                <p>참가자가 없습니다.</p>
              ) : (
                sortedWaiting.map((name) => (
                  <p key={name}>
                    {hostName === name ? "[HOST] " : ""}
                    {name}
                  </p>
                ))
              )}
            </div>
          )}

          {(mode === "playing" || mode === "result") && (
            <div className="message-box">
              {rankedUsers.length === 0 ? (
                <p>점수 데이터가 없습니다.</p>
              ) : (
                rankedUsers.map((user, idx) => (
                  <p key={`${user.name}-${idx}`}>
                    {idx + 1}. {user.name} - {user.score}
                  </p>
                ))
              )}
            </div>
          )}

          {mode === "playing" && myRank > 0 && <p className="message-box">내 순위: {myRank}위 · {myScore}점</p>}
        </div>
        <div className="dialog-actions">
          <button className="secondary-button" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  );
}
