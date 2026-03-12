import { useMemo, useState } from "react";

type AchievementView = {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  currentProgress: number;
  targetProgress: number;
  isCompleted: boolean;
  isAchieved: boolean;
  tier: "bronze" | "silver" | "gold" | "diamond";
  isHidden: boolean;
  groupId?: string;
  groupTitle?: string;
  stage: number;
  totalStages: number;
  displayOrder: number;
};

const TIER_COLORS: Record<AchievementView["tier"], string> = {
  bronze: "#B45309",
  silver: "#6B7280",
  gold: "#D97706",
  diamond: "#0284C7",
};

const TIER_ICONS: Record<AchievementView["tier"], string> = {
  bronze: "🥉",
  silver: "🥈",
  gold: "🥇",
  diamond: "💎",
};

export function AchievementScreen({
  achievements,
  achTab,
  claimableCount,
  achievementLoading,
  achievementError,
  onBack,
  onChangeAchTab,
  onClaim,
  onRefreshAchievements,
}: {
  achievements: AchievementView[];
  achTab: "inProgress" | "claimable" | "completed";
  claimableCount: number;
  achievementLoading: boolean;
  achievementError: string;
  onBack: () => void;
  onChangeAchTab: (tab: "inProgress" | "claimable" | "completed") => void;
  onClaim: (id: string) => Promise<void>;
  onRefreshAchievements: () => void;
}) {
  const [claimingIds, setClaimingIds] = useState<Set<string>>(new Set());
  const sorted = useMemo(
    () => [...achievements].sort((a, b) => a.displayOrder - b.displayOrder),
    [achievements]
  );

  const emptyState = useMemo(() => {
    if (achTab === "claimable") {
      return { icon: "🎁", message: "받을 수 있는 보상이 없습니다." };
    }
    if (achTab === "completed") {
      return { icon: "🏆", message: "아직 완료한 도전과제가 없습니다." };
    }
    return { icon: "🎯", message: "진행 중인 도전과제가 없습니다." };
  }, [achTab]);

  return (
    <section className="achievement-screen" onClick={(event) => event.stopPropagation()}>
      <div className="achievement-shell">
        <header className="achievement-header">
          <div className="achievement-header-title">
            <h2>도전과제</h2>
            <span className="achievement-header-accent" aria-hidden="true" />
          </div>
          <button className="achievement-close" onClick={onBack} aria-label="닫기">
            <svg viewBox="0 0 24 24" focusable="false">
              <path
                d="M6 6l12 12M18 6 6 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </header>

        <div className="achievement-tabs">
          <button
            className={achTab === "inProgress" ? "achievement-tab is-active" : "achievement-tab"}
            onClick={() => onChangeAchTab("inProgress")}
          >
            진행중
          </button>
          <button
            className={achTab === "claimable" ? "achievement-tab is-active" : "achievement-tab"}
            onClick={() => onChangeAchTab("claimable")}
          >
            보상받기
            {claimableCount > 0 ? <span className="achievement-tab-badge">{claimableCount}</span> : null}
          </button>
          <button
            className={achTab === "completed" ? "achievement-tab is-active" : "achievement-tab"}
            onClick={() => onChangeAchTab("completed")}
          >
            완료
          </button>
        </div>

        <div className="achievement-body">
          {achievementLoading ? <div className="achievement-state">도전과제를 불러오는 중...</div> : null}

          {!achievementLoading && achievementError ? (
            <div className="achievement-state">
              <p>도전과제를 불러오지 못했습니다.</p>
              <button className="secondary-button" onClick={onRefreshAchievements}>
                다시 시도
              </button>
            </div>
          ) : null}

          {!achievementLoading && !achievementError && sorted.length === 0 ? (
            <div className="achievement-empty">
              <div className="achievement-empty-icon" aria-hidden="true">{emptyState.icon}</div>
              <p>{emptyState.message}</p>
            </div>
          ) : null}

          {!achievementLoading && !achievementError && sorted.length > 0 ? (
            <div className="achievement-list">
              {sorted.map((achievement) => {
                const hiddenLocked = achievement.isHidden && !achievement.isAchieved && !achievement.isCompleted;
                const percent =
                  achievement.targetProgress > 0
                    ? Math.min(100, Math.round((achievement.currentProgress / achievement.targetProgress) * 100))
                    : 0;
                const claiming = claimingIds.has(achievement.id);
                const isClaimable = achievement.isAchieved && !achievement.isCompleted;
                const tierColor = TIER_COLORS[achievement.tier];
                const isEvolveClaim = Boolean(achievement.groupId && achievement.stage < achievement.totalStages);

                return (
                  <article
                    key={achievement.id}
                    className={
                      isClaimable
                        ? "achievement-card is-claimable"
                        : achievement.isCompleted
                          ? "achievement-card is-completed"
                          : "achievement-card"
                    }
                  >
                    {achievement.groupId ? (
                      <div className="achievement-evolution-head">
                        <div className="achievement-evolution-title">
                          <span aria-hidden="true">{hiddenLocked ? "?" : "✨"}</span>
                          <span>{hiddenLocked ? "???" : achievement.groupTitle || "진화형 도전과제"}</span>
                        </div>
                        <div className="achievement-evolution-stage">
                          {hiddenLocked ? "?/?" : `${achievement.stage}/${achievement.totalStages}`}
                        </div>
                      </div>
                    ) : null}

                    <div className="achievement-card-main">
                      <div
                        className={hiddenLocked ? "achievement-icon-box is-hidden" : "achievement-icon-box"}
                        style={hiddenLocked ? undefined : { color: tierColor, background: `${tierColor}18` }}
                      >
                        <span aria-hidden="true">{hiddenLocked ? "?" : TIER_ICONS[achievement.tier]}</span>
                        {achievement.isCompleted ? <i className="achievement-check">✓</i> : null}
                      </div>

                      <div className="achievement-copy">
                        <div className="achievement-copy-top">
                          <strong>{hiddenLocked ? "???" : achievement.title}</strong>
                          {hiddenLocked ? (
                            <span className="achievement-meta-chip is-muted">잠금</span>
                          ) : achievement.rewardCoins > 0 ? (
                            <span className="achievement-reward-chip">
                              <span aria-hidden="true">🪙</span>
                              {achievement.rewardCoins}
                            </span>
                          ) : null}
                        </div>
                        <p>{hiddenLocked ? "숨겨진 도전과제입니다." : achievement.description}</p>
                      </div>
                    </div>

                    {hiddenLocked ? (
                      <div className="achievement-progress-block is-hidden">
                        <div className="achievement-progress-copy">
                          <span>? / ?</span>
                          <span>?%</span>
                        </div>
                        <div className="achievement-progress-track" />
                      </div>
                    ) : isClaimable ? (
                      <button
                        className={isEvolveClaim ? "achievement-claim-button is-evolve" : "achievement-claim-button"}
                        disabled={claiming}
                        onClick={() => {
                          setClaimingIds((prev) => new Set(prev).add(achievement.id));
                          void onClaim(achievement.id).finally(() => {
                            setClaimingIds((prev) => {
                              const next = new Set(prev);
                              next.delete(achievement.id);
                              return next;
                            });
                          });
                        }}
                      >
                        <span aria-hidden="true">{isEvolveClaim ? "✨" : "🎁"}</span>
                        <span>{claiming ? "수령 중..." : isEvolveClaim ? "각성 및 다음 단계로" : "보상 받기"}</span>
                        {achievement.rewardCoins > 0 ? <b>+{achievement.rewardCoins}</b> : null}
                      </button>
                    ) : (
                      <div className="achievement-progress-block">
                        <div className="achievement-progress-copy">
                          <span>{achievement.currentProgress} / {achievement.targetProgress}</span>
                          <span>{achievement.isCompleted ? "완료!" : `${percent}%`}</span>
                        </div>
                        <div className="achievement-progress-track">
                          <span
                            style={{
                              width: `${percent}%`,
                              background: achievement.isCompleted ? "#ff6b6b" : tierColor,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
