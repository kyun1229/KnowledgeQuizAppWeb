import { useState } from "react";
import { ConfirmDialog } from "../../../components/CommonScreens";
import { useNotifications } from "../../../../lib/state/notificationContext";

type Quizbook = {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  questionCount: number;
  official: boolean;
  creator?: string;
  comment?: string;
  tags?: string[];
  playedCount?: number;
  recommendedCount?: number;
};

export function MySavedQuizbookScreen({
  quizbooks,
  onClose,
  onStartQuiz,
  onRemoveSaved,
}: {
  quizbooks: Quizbook[];
  onClose: () => void;
  onStartQuiz: (quizbook: Quizbook) => void;
  onRemoveSaved: (id: string) => void;
}) {
  const { addInfo } = useNotifications();
  const [confirmTarget, setConfirmTarget] = useState<Quizbook | null>(null);
  const [detailTarget, setDetailTarget] = useState<Quizbook | null>(null);
  const [isClosing, setIsClosing] = useState(false);
  const [isDetailClosing, setIsDetailClosing] = useState(false);

  const closeScreenWithAnimation = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  const closeDetailWithAnimation = () => {
    if (isDetailClosing) return;
    setIsDetailClosing(true);
    window.setTimeout(() => {
      setDetailTarget(null);
      setIsDetailClosing(false);
    }, 180);
  };

  return (
    <section className={isClosing ? "saved-quizbook-shell is-closing" : "saved-quizbook-shell"} onClick={closeScreenWithAnimation}>
      <div className={isClosing ? "saved-quizbook-screen is-closing" : "saved-quizbook-screen"} onClick={(event) => event.stopPropagation()}>
        <div className="saved-quizbook-header">
          <div className="saved-quizbook-header-row">
            <div className="saved-quizbook-header-spacer" aria-hidden="true" />
            <h2>내가 담은 퀴즈북</h2>
            <button className="saved-quizbook-close" onClick={closeScreenWithAnimation} aria-label="닫기">
              ×
            </button>
          </div>
          <span className="saved-quizbook-accent" aria-hidden="true" />
        </div>

        <div className="saved-quizbook-body">
          {quizbooks.length === 0 ? (
            <div className="saved-quizbook-empty">
              <div className="saved-quizbook-empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <path
                    d="M17 3a2 2 0 0 1 2 2v16l-7-4-7 4V5a2 2 0 0 1 2-2h10Zm0 1.5H7A.5.5 0 0 0 6.5 5v13.42l5.5-3.15 5.5 3.15V5a.5.5 0 0 0-.5-.5Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
              <p>담은 퀴즈북이 없습니다</p>
            </div>
          ) : (
            <div className="saved-quizbook-list">
              {quizbooks.map((quizbook) => (
                <div key={`saved-screen-${quizbook.id}`} className="saved-quizbook-card">
                  <button className="saved-quizbook-main" onClick={() => setDetailTarget(quizbook)}>
                    <div className="saved-quizbook-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" focusable="false">
                        <path
                          d="M6 4.75A2.75 2.75 0 0 1 8.75 2h8.5A2.75 2.75 0 0 1 20 4.75v13.5A1.75 1.75 0 0 1 18.25 20H8.5A4.5 4.5 0 0 0 6 20.76V4.75Zm2.75-1.25c-.69 0-1.25.56-1.25 1.25v11.6A5.95 5.95 0 0 1 8.5 16h9.75a.25.25 0 0 0 .25-.25V4.75c0-.69-.56-1.25-1.25-1.25h-8.5ZM8.5 17.5a3 3 0 0 0 0 6h9.75A1.75 1.75 0 0 0 20 21.75V19.4c-.49.38-1.11.6-1.75.6H8.5a1.5 1.5 0 0 1 0-3Z"
                          fill="currentColor"
                        />
                      </svg>
                    </div>
                    <span className="saved-quizbook-text">
                      <strong>{quizbook.title}</strong>
                      <span>
                        <svg viewBox="0 0 24 24" focusable="false">
                          <path
                            d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm0 2c-4.42 0-8 2.01-8 4.5V20h16v-1.5c0-2.49-3.58-4.5-8-4.5Z"
                            fill="currentColor"
                          />
                        </svg>
                        <em>{quizbook.creator || "알 수 없음"}</em>
                      </span>
                    </span>
                  </button>

                  <button className="saved-quizbook-delete" onClick={() => setConfirmTarget(quizbook)} aria-label="저장 해제">
                    <svg viewBox="0 0 24 24" focusable="false">
                      <path
                        d="M9 3h6l1 2h4v2H4V5h4l1-2Zm1 6h2v8h-2V9Zm4 0h2v8h-2V9ZM6 9h2v8H6V9Zm1 12a2 2 0 0 1-2-2V8h14v11a2 2 0 0 1-2 2H7Z"
                        fill="currentColor"
                      />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmTarget && (
        <ConfirmDialog
          title="담은 퀴즈북 해제"
          description={`'${confirmTarget.title}' 저장을 해제할까요?`}
          confirmLabel="해제"
          onCancel={() => setConfirmTarget(null)}
          onConfirm={() => {
            onRemoveSaved(confirmTarget.id);
            addInfo("퀴즈북", "담은 퀴즈북을 삭제했습니다.");
            setConfirmTarget(null);
          }}
        />
      )}

      {detailTarget && (
        <div className={isDetailClosing ? "modal-backdrop is-closing" : "modal-backdrop"} onClick={closeDetailWithAnimation}>
          <div
            className={isDetailClosing ? "modal-card dialog-card quizbook-detail-dialog is-closing" : "modal-card dialog-card quizbook-detail-dialog"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header quizbook-detail-header">
              <div className="quizbook-detail-title-wrap">
                <h3>{detailTarget.title}</h3>
                <span className="quizbook-detail-accent" aria-hidden="true" />
              </div>
              <button className="quizbook-detail-close" onClick={closeDetailWithAnimation} aria-label="닫기">
                ×
              </button>
            </div>

            <div className="modal-content dialog-body quizbook-detail-body">
              <section className="quizbook-detail-section">
                <h4>제작자</h4>
                <div className="quizbook-detail-panel quizbook-detail-owner-panel">
                  <strong>{detailTarget.creator || "알 수 없음"}</strong>
                </div>
              </section>

              <div className="quizbook-detail-stats">
                <div className="quizbook-detail-stat-card">
                  <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                    <path d="M5.75 4.75h12.5a1.75 1.75 0 0 1 1.75 1.75v9.25a1.75 1.75 0 0 1-1.75 1.75H12l-4.25 3v-3H5.75A1.75 1.75 0 0 1 4 15.75V6.5a1.75 1.75 0 0 1 1.75-1.75Z" />
                    <path d="M8 9.25h8M8 12h5" />
                  </svg>
                  <span className="quizbook-detail-stat-value">{detailTarget.questionCount}</span>
                  <span className="quizbook-detail-stat-label">문제 수</span>
                </div>
                <div className="quizbook-detail-stat-card">
                  <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                    <circle cx="12" cy="12" r="8" />
                    <path d="m10 8 6 4-6 4V8Z" />
                  </svg>
                  <span className="quizbook-detail-stat-value">{detailTarget.playedCount ?? 0}</span>
                  <span className="quizbook-detail-stat-label">플레이 수</span>
                </div>
                <div className="quizbook-detail-stat-card">
                  <svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
                    <path d="M12 20s-6.5-4.35-8.25-8.1C2.2 8.54 4.02 5 7.7 5c1.83 0 3.08.96 4.3 2.45C13.22 5.96 14.47 5 16.3 5c3.68 0 5.5 3.54 3.95 6.9C18.5 15.65 12 20 12 20Z" />
                  </svg>
                  <span className="quizbook-detail-stat-value">{detailTarget.recommendedCount ?? 0}</span>
                  <span className="quizbook-detail-stat-label">추천 수</span>
                </div>
              </div>

              {detailTarget.comment ? (
                <section className="quizbook-detail-section">
                  <h4>설명</h4>
                  <div className="quizbook-detail-panel">
                    <p>{detailTarget.comment}</p>
                  </div>
                </section>
              ) : null}

              {detailTarget.tags && detailTarget.tags.length > 0 ? (
                <section className="quizbook-detail-section">
                  <h4>카테고리</h4>
                  <div className="quizbook-detail-tags">
                    {detailTarget.tags.map((tag) => (
                      <span key={`saved-detail-tag-${detailTarget.id}-${tag}`} className="quizbook-detail-chip">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="quizbook-detail-section">
                <h4>퀴즈북 공유</h4>
                <div className="quizbook-detail-share">
                  <div className="quizbook-detail-id">{detailTarget.id}</div>
                  <button
                    className="primary-button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(detailTarget.id);
                        addInfo("퀴즈북", "ID가 복사되었습니다.");
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                  >
                    ID 복사
                  </button>
                </div>
              </section>
            </div>

            <div className="dialog-actions">
              <button className="secondary-button" onClick={closeDetailWithAnimation}>
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
