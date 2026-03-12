export type UserListState = "waiting" | "playing" | "result";
export type QuizbookListType = "selectToPlay" | "saved" | "search" | "my";

export type Difficulty = "normal" | "expert" | "master" | "legend" | "mythic" | "omega";
export type BigCategory = "academic" | "cultureAndMedia" | "knowledge" | "etc";
export type Category =
  | "literature"
  | "language"
  | "society"
  | "economy"
  | "history"
  | "science"
  | "math"
  | "computer"
  | "engineering"
  | "medicine"
  | "agriculture"
  | "sports"
  | "art"
  | "music"
  | "fashionBeauty"
  | "game"
  | "cartoon"
  | "drama"
  | "film"
  | "broadcasting"
  | "world"
  | "food"
  | "anniversaryEvent"
  | "knowledge"
  | "nonSense"
  | "idioms";

export const categoryToBigCategory: Record<Category, BigCategory> = {
  literature: "academic",
  language: "academic",
  society: "academic",
  economy: "academic",
  history: "academic",
  science: "academic",
  math: "academic",
  computer: "academic",
  engineering: "academic",
  medicine: "academic",
  agriculture: "academic",
  sports: "cultureAndMedia",
  art: "cultureAndMedia",
  music: "cultureAndMedia",
  fashionBeauty: "cultureAndMedia",
  game: "cultureAndMedia",
  cartoon: "cultureAndMedia",
  drama: "cultureAndMedia",
  film: "cultureAndMedia",
  broadcasting: "cultureAndMedia",
  world: "cultureAndMedia",
  food: "cultureAndMedia",
  anniversaryEvent: "cultureAndMedia",
  knowledge: "etc",
  nonSense: "etc",
  idioms: "etc",
};
