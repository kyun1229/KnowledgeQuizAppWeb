export interface Quizbook {
  id: string;
  title: string;
  uid: string;
  userName: string;
  comment: string;
  createdAt: string;
  tags: string[];
  isPublic: boolean;
  isOfficial: boolean;
  isCertified: boolean;
  isDeleted: boolean;
  howManyQuizs: number;
  howManyRecommended: number;
  howManyPlayed: number;
}

export function parseQuizbook(row: Record<string, unknown>): Quizbook {
  return {
    id: String(row.qbid ?? row.id ?? ""),
    title: String(row.title ?? ""),
    uid: String(row.uid ?? ""),
    userName: String(row.user_name ?? ""),
    comment: String(row.comment ?? ""),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    tags: Array.isArray(row.tags) ? row.tags.map((item) => String(item)) : [],
    isPublic: Boolean(row.is_public),
    isOfficial: Boolean(row.is_official),
    isCertified: Boolean(row.is_certified),
    isDeleted: Boolean(row.is_deleted),
    howManyQuizs: Number(row.how_many_quizs ?? 0),
    howManyRecommended: Number(row.how_many_recommended ?? 0),
    howManyPlayed: Number(row.how_many_played ?? 0),
  };
}
