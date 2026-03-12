export type AnnouncementType = "update" | "quizbook" | "info" | "ad";
export type AnnouncementStyle = "book" | "rocket" | "shimmerGradient" | "imageOverlay" | "glass";

export interface Announcement {
  id: string;
  type: AnnouncementType;
  style?: AnnouncementStyle;
  title: string;
  subtitle?: string;
  content?: string;
  quizbookId?: string;
  imageUrl?: string;
  actionUrl?: string;
  isActive: boolean;
  priority: number;
  startDate?: string;
  endDate?: string;
  createdAt?: string;
}

export function parseAnnouncement(row: Record<string, unknown>): Announcement {
  return {
    id: String(row.id ?? crypto.randomUUID()),
    type: (String(row.type ?? "info") as AnnouncementType),
    style: row.style ? (String(row.style) as AnnouncementStyle) : undefined,
    title: String(row.title ?? ""),
    subtitle: row.subtitle ? String(row.subtitle) : undefined,
    content: row.content ? String(row.content) : undefined,
    quizbookId: row.quizbook_id ? String(row.quizbook_id) : undefined,
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    actionUrl: row.action_url ? String(row.action_url) : undefined,
    isActive: row.is_active == null ? true : Boolean(row.is_active),
    priority: Number(row.priority ?? 0),
    startDate: row.start_date ? String(row.start_date) : undefined,
    endDate: row.end_date ? String(row.end_date) : undefined,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}
