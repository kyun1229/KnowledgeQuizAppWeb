export type AnnouncementCardItem = {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  type: string;
  style?: string;
  imageUrl?: string;
  createdAt: string;
};

type CardKind = "book" | "rocket" | "glass" | "imageOverlay" | "shimmerGradient";

function normalizeKind(type: string, style?: string): CardKind {
  const normalizedStyle = String(style ?? "").trim();
  if (
    normalizedStyle === "book" ||
    normalizedStyle === "rocket" ||
    normalizedStyle === "glass" ||
    normalizedStyle === "imageOverlay" ||
    normalizedStyle === "shimmerGradient"
  ) {
    return normalizedStyle;
  }

  const normalizedType = String(type ?? "info").toLowerCase();
  if (normalizedType === "quizbook") return "book";
  if (normalizedType === "update") return "rocket";
  if (normalizedType === "ad") return "imageOverlay";
  return "glass";
}

function getTagText(type: string): string {
  const normalizedType = String(type ?? "info").toLowerCase();
  if (normalizedType === "update") return "업데이트";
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

export function AnnouncementCard({
  announcement,
  onOpen,
  disableOpen = false,
}: {
  announcement: AnnouncementCardItem;
  onOpen: (item: AnnouncementCardItem) => void;
  disableOpen?: boolean;
}) {
  const kind = normalizeKind(announcement.type, announcement.style);
  const icon = getIcon(announcement.type);
  const tag = getTagText(announcement.type);
  const subText = announcement.subtitle || announcement.content;

  return (
    <button
      className={`announcement-card announcement-card--${kind}`}
      onClick={() => {
        if (disableOpen) return;
        onOpen(announcement);
      }}
    >
      {kind === "book" && <span className="announcement-bg-icon">📖</span>}
      {kind === "book" && <span className="announcement-mini-icon">📚</span>}
      {kind === "rocket" && <span className="announcement-bg-icon announcement-bg-icon-rocket">🚀</span>}
      {kind === "rocket" && <span className="announcement-star announcement-star-a">✦</span>}
      {kind === "rocket" && <span className="announcement-star announcement-star-b">✦</span>}
      {kind === "glass" && <span className="announcement-glass-orb orb-a" />}
      {kind === "glass" && <span className="announcement-glass-orb orb-b" />}
      {kind === "shimmerGradient" && <span className="announcement-shimmer-diamond">◇</span>}
      {kind === "shimmerGradient" && <span className="announcement-shimmer-spark">✨</span>}
      {(kind === "imageOverlay" || kind === "shimmerGradient") && <span className="announcement-overlay" aria-hidden />}

      {kind === "book" && (
        <span className="announcement-pill announcement-pill-hot">
          <span>🔥</span>
          HOT
        </span>
      )}
      {kind === "rocket" && <span className="announcement-pill announcement-pill-new">NEW</span>}
      {kind === "imageOverlay" && <span className="announcement-pill announcement-pill-ad">AD</span>}
      {kind === "shimmerGradient" && (
        <span className="announcement-pill announcement-pill-hot">
          <span>📈</span>
          실전
        </span>
      )}
      {kind === "glass" && <span className="announcement-pill announcement-pill-glass">{tag}</span>}

      {kind === "imageOverlay" && announcement.imageUrl && (
        <img className="announcement-bg-image" src={announcement.imageUrl} alt="" />
      )}

      <div className={`announcement-content announcement-content--${kind}`}>
        {kind === "glass" ? (
          <div className="announcement-title-row announcement-title-row--glass">
            <span className="announcement-type-icon">{icon}</span>
            <strong>{announcement.title}</strong>
          </div>
        ) : (
          <strong className="announcement-title">{announcement.title}</strong>
        )}
        {subText && <p className={kind === "glass" ? "announcement-sub announcement-sub--glass" : "announcement-sub"}>{subText}</p>}
      </div>
    </button>
  );
}
