import type { ResultStats } from "../types";

interface ScoreEntry {
  name: string;
  score: number;
}

interface ResultViewProps {
  podiumScores: ScoreEntry[];
  otherScores: ScoreEntry[];
  displayScores: ScoreEntry[];
  stats: ResultStats;
  showBackButton: boolean;
  onBackToLobby: () => void;
}

export function ResultView(props: ResultViewProps) {
  const { podiumScores, otherScores, displayScores, stats, showBackButton, onBackToLobby } = props;

  if (displayScores.length === 0) {
    return showBackButton ? (
      <div className="button-row">
        <button type="button" onClick={onBackToLobby}>
          로비로 복귀
        </button>
      </div>
    ) : null;
  }

  const listToRender = otherScores.length > 0 ? otherScores : displayScores;

  return (
    <>
      <div className="score-box">
        <h3>점수</h3>
        <div className="metrics-grid result-metrics">
          <article className="metric-card">
            <span>본 문제 수</span>
            <strong>{stats.questionsSeen}</strong>
          </article>
          <article className="metric-card">
            <span>정답 / 시도</span>
            <strong>
              {stats.correctAnswers}/{stats.answerAttempts}
            </strong>
          </article>
          <article className="metric-card">
            <span>정답률</span>
            <strong>{stats.accuracyPercent}%</strong>
          </article>
          <article className="metric-card">
            <span>투표 기여</span>
            <strong>
              S {stats.skipVotesCast} / H {stats.hintVotesCast}
            </strong>
          </article>
        </div>
        {podiumScores.length > 0 && (
          <div className="podium-grid">
            {podiumScores.map((entry, index) => (
              <article key={`${entry.name}-${entry.score}`} className={`podium-card p${index + 1}`}>
                <span className="podium-rank">#{index + 1}</span>
                <strong className="podium-name">{entry.name}</strong>
                <span className="podium-score">{entry.score}점</span>
              </article>
            ))}
          </div>
        )}

        {(podiumScores.length === 0 || otherScores.length > 0) && (
          <ul className="member-list" aria-label="최종 순위 목록">
            {listToRender.map((entry, index) => (
              <li key={`${entry.name}-${entry.score}`}>
                <span className={`rank-badge rank-${index + 1}`}>
                  #{podiumScores.length > 0 ? index + 4 : index + 1}
                </span>
                {entry.name}: {entry.score}
              </li>
            ))}
          </ul>
        )}
      </div>

      {showBackButton && (
        <div className="button-row">
          <button type="button" onClick={onBackToLobby}>
            로비로 복귀
          </button>
        </div>
      )}
    </>
  );
}
