import type { AnnouncementCardItem } from "./AnnouncementCard";

function getTagText(type: string): string {
  const normalizedType = String(type ?? "info").toLowerCase();
  if (normalizedType === "update") return "UPDATE";
  if (normalizedType === "quizbook") return "추천";
  if (normalizedType === "ad") return "광고";
  return "안내";
}

function getIcon(type: string): string {
  const normalizedType = String(type ?? "info").toLowerCase();
  if (normalizedType === "update") return "🚀";
  if (normalizedType === "quizbook") return "📚";
  if (normalizedType === "ad") return "📢";
  return "💡";
}

function getVariant(type: string): "info" | "update" | "ad" {
  const normalizedType = String(type ?? "info").toLowerCase();
  if (normalizedType === "update") return "update";
  if (normalizedType === "ad") return "ad";
  return "info";
}

function formatDate(value: string): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ko-KR");
}

export function AnnouncementDialog({
  announcement,
  onClose,
}: {
  announcement: AnnouncementCardItem;
  onClose: () => void;
}) {
  const variant = getVariant(announcement.type);
  const tag = getTagText(announcement.type);
  const icon = getIcon(announcement.type);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className={`modal-card announcement-detail-dialog announcement-detail-dialog--${variant}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="announcement-detail-head">
          <div className="announcement-detail-toprow">
            <span className={`announcement-detail-tag announcement-detail-tag--${variant}`}>{tag}</span>
            <button className="announcement-detail-close" onClick={onClose} aria-label="닫기">
              ×
            </button>
          </div>

          <div className="announcement-detail-icon" aria-hidden="true">
            {icon}
          </div>

          <h3>{announcement.title}</h3>
          {announcement.subtitle ? <p className="announcement-detail-subtitle">{announcement.subtitle}</p> : null}
        </div>

        <div className="announcement-detail-body">
          {variant === "ad" && announcement.imageUrl ? (
            <div className="announcement-detail-image-wrap">
              <img src={announcement.imageUrl} alt="" className="announcement-detail-image" />
            </div>
          ) : null}

          <section className="announcement-detail-content-card">
            {variant === "update" ? <strong className="announcement-detail-section-title">변경 사항</strong> : null}
            <p className="announcement-detail-content">
              {announcement.content || announcement.subtitle || "내용이 없습니다."}
            </p>
          </section>

          <p className="announcement-detail-date">{formatDate(announcement.createdAt)}</p>
        </div>

        <div className="announcement-detail-actions">
          <button className="primary-button announcement-detail-confirm" onClick={onClose}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
