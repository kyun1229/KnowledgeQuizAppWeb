const CATEGORY_LABELS: Record<string, string> = {
  literature: "문학",
  language: "언어",
  society: "사회",
  economy: "경제",
  history: "역사",
  science: "과학",
  math: "수학",
  computer: "컴퓨터",
  engineering: "공학",
  medicine: "의학",
  agriculture: "농업",
  sports: "스포츠",
  art: "예술",
  music: "음악",
  fashionBeauty: "패션/뷰티",
  game: "게임",
  cartoon: "만화",
  drama: "드라마",
  film: "영화",
  broadcasting: "방송",
  world: "세계",
  food: "음식",
  anniversaryEvent: "기념일/행사",
  knowledge: "상식",
  nonSense: "넌센스",
  idioms: "관용표현",
};

export function toKoreanCategoryLabel(category: string): string {
  const key = String(category ?? "").trim();
  return CATEGORY_LABELS[key] ?? key;
}

