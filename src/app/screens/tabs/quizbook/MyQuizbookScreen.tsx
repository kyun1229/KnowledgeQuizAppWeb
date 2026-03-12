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
};

export function MyQuizbookScreen({
  quizbooks,
  onClose,
  onStartQuiz,
  onDeleteQuizbook,
}: {
  quizbooks: Quizbook[];
  onClose: () => void;
  onStartQuiz: (quizbook: Quizbook) => void;
  onDeleteQuizbook: (id: string) => void;
}) {
  const { addInfo } = useNotifications();
  const [confirmTarget, setConfirmTarget] = useState<Quizbook | null>(null);
  const [isClosing, setIsClosing] = useState(false);

  const closeScreenWithAnimation = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 180);
  };

  return (
    <section className={isClosing ? "saved-quizbook-shell is-closing" : "saved-quizbook-shell"} onClick={closeScreenWithAnimation}>
      <div className={isClosing ? "saved-quizbook-screen is-closing" : "saved-quizbook-screen"} onClick={(event) => event.stopPropagation()}>
        <div className="saved-quizbook-header">
          <div className="saved-quizbook-header-row">
            <div className="saved-quizbook-header-spacer" aria-hidden="true" />
            <h2>내가 만든 퀴즈북</h2>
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
                    d="M6 4.75A2.75 2.75 0 0 1 8.75 2h8.5A2.75 2.75 0 0 1 20 4.75v13.5A1.75 1.75 0 0 1 18.25 20H8.5A4.5 4.5 0 0 0 6 20.76V4.75Zm2.75-1.25c-.69 0-1.25.56-1.25 1.25v11.6A5.95 5.95 0 0 1 8.5 16h9.75a.25.25 0 0 0 .25-.25V4.75c0-.69-.56-1.25-1.25-1.25h-8.5Z"
                    fill="currentColor"
                  />
                </svg>
              </div>
              <p>만든 퀴즈북이 없습니다.</p>
            </div>
          ) : (
            <div className="saved-quizbook-list">
              {quizbooks.map((quizbook) => (
                <div key={`my-screen-${quizbook.id}`} className="saved-quizbook-card">
                  <button className="saved-quizbook-main" onClick={() => onStartQuiz(quizbook)}>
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
                            d="M5.75 4.75h12.5a1.75 1.75 0 0 1 1.75 1.75v9.25a1.75 1.75 0 0 1-1.75 1.75H12l-4.25 3v-3H5.75A1.75 1.75 0 0 1 4 15.75V6.5a1.75 1.75 0 0 1 1.75-1.75Z"
                            fill="currentColor"
                          />
                        </svg>
                        <em>{quizbook.questionCount}문제</em>
                      </span>
                    </span>
                  </button>

                  <button className="saved-quizbook-delete" onClick={() => setConfirmTarget(quizbook)} aria-label="퀴즈북 삭제">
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
          title="내 퀴즈북 삭제"
          description={`'${confirmTarget.title}' 퀴즈북을 삭제할까요?`}
          confirmLabel="삭제"
          onCancel={() => setConfirmTarget(null)}
          onConfirm={() => {
            onDeleteQuizbook(confirmTarget.id);
            addInfo("퀴즈북", "만든 퀴즈북을 삭제했습니다.");
            setConfirmTarget(null);
          }}
        />
      )}
    </section>
  );
}
