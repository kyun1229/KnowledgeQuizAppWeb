import type { Quiz } from "../models/quiz";
import type { Quizbook } from "../models/quizbook";

const now = "2026-03-11T00:00:00.000Z";

export const localQuizbooks: Quizbook[] = [
  {
    id: "local_general_starter",
    title: "기본 상식 스타터",
    uid: "local",
    userName: "로컬 퀴즈",
    comment: "웹에서 바로 시작할 수 있는 기본 상식 문제 모음입니다.",
    createdAt: now,
    tags: ["상식", "입문", "로컬"],
    isPublic: true,
    isOfficial: true,
    isCertified: true,
    isDeleted: false,
    howManyQuizs: 8,
    howManyRecommended: 0,
    howManyPlayed: 0,
  },
  {
    id: "local_world_mix",
    title: "세계사/과학 믹스",
    uid: "local",
    userName: "로컬 퀴즈",
    comment: "역사와 과학을 섞은 웹 데모용 퀴즈북입니다.",
    createdAt: now,
    tags: ["역사", "과학", "로컬"],
    isPublic: true,
    isOfficial: true,
    isCertified: true,
    isDeleted: false,
    howManyQuizs: 8,
    howManyRecommended: 0,
    howManyPlayed: 0,
  },
];

const localQuizMap: Record<string, Quiz[]> = {
  local_general_starter: [
    {
      id: "local-q-1",
      answer: ["대한민국", "한국"],
      hint: ["ㄷㅎㅁㄱ"],
      category: "knowledge",
      playTime: 30,
      explanation: "동아시아에 위치한 나라로, 수도는 서울입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-2",
      answer: ["에베레스트", "에베레스트산"],
      hint: ["ㅇㅂㄹㅅㅌ"],
      category: "world",
      playTime: 30,
      explanation: "세계에서 가장 높은 산의 이름입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-3",
      answer: ["광합성"],
      hint: ["ㄱㅎㅅ"],
      category: "science",
      playTime: 30,
      explanation: "식물이 빛에너지를 이용해 양분을 만드는 작용입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-4",
      answer: ["세종대왕", "세종"],
      hint: ["ㅅㅈㄷㅇ"],
      category: "history",
      playTime: 30,
      explanation: "훈민정음을 창제한 조선의 왕입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-5",
      answer: ["태양"],
      hint: ["ㅌㅇ"],
      category: "science",
      playTime: 30,
      explanation: "지구가 공전하는 중심 천체입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-6",
      answer: ["피타고라스"],
      hint: ["ㅍㅌㄱㄹㅅ"],
      category: "math",
      playTime: 30,
      explanation: "직각삼각형의 정리로 유명한 고대 그리스 수학자입니다.",
      difficulty: "expert",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-7",
      answer: ["인터넷"],
      hint: ["ㅇㅌㄴ"],
      category: "computer",
      playTime: 30,
      explanation: "전 세계 컴퓨터 네트워크를 연결하는 통신망입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
    {
      id: "local-q-8",
      answer: ["브라질"],
      hint: ["ㅂㄹㅈ"],
      category: "world",
      playTime: 30,
      explanation: "남아메리카에서 가장 넓은 면적을 가진 나라입니다.",
      difficulty: "normal",
      qbid: "local_general_starter",
    },
  ],
  local_world_mix: [
    {
      id: "local-q-9",
      answer: ["갈릴레오 갈릴레이", "갈릴레오"],
      hint: ["ㄱㄹㄹㅇ"],
      category: "science",
      playTime: 35,
      explanation: "망원경 관측으로 근대 과학 발전에 기여한 이탈리아 과학자입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-10",
      answer: ["아인슈타인"],
      hint: ["ㅇㅇㅅㅌㅇ"],
      category: "science",
      playTime: 35,
      explanation: "상대성 이론으로 유명한 물리학자입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-11",
      answer: ["르네상스"],
      hint: ["ㄹㄴㅅㅅ"],
      category: "history",
      playTime: 35,
      explanation: "유럽에서 고전 문화가 부흥한 문예 운동입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-12",
      answer: ["증기기관"],
      hint: ["ㅈㄱㄱㄱ"],
      category: "engineering",
      playTime: 35,
      explanation: "산업혁명 시기에 핵심 동력 장치로 쓰인 기계입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-13",
      answer: ["나일강", "나일"],
      hint: ["ㄴㅇㄱ"],
      category: "world",
      playTime: 35,
      explanation: "아프리카 북동부를 흐르는 매우 긴 강입니다.",
      difficulty: "normal",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-14",
      answer: ["DNA", "디엔에이"],
      hint: ["ㄷㅇㅇ"],
      category: "medicine",
      playTime: 35,
      explanation: "유전 정보를 저장하는 생체 분자입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-15",
      answer: ["월드와이드웹", "www", "world wide web"],
      hint: ["ㅇㄷㅇㅇㄷㅇ"],
      category: "computer",
      playTime: 35,
      explanation: "인터넷 위에서 하이퍼텍스트 문서를 연결하는 정보 시스템입니다.",
      difficulty: "expert",
      qbid: "local_world_mix",
    },
    {
      id: "local-q-16",
      answer: ["로마"],
      hint: ["ㄹㅁ"],
      category: "history",
      playTime: 35,
      explanation: "고대 제국의 중심지였고 현재는 이탈리아의 수도입니다.",
      difficulty: "normal",
      qbid: "local_world_mix",
    },
  ],
};

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

export function getLocalQuizbooks(): Quizbook[] {
  return localQuizbooks;
}

export function getLocalQuizzesByQuizbookId(quizbookId: string): Quiz[] {
  if (quizbookId === "all_random_official") {
    const all = Object.values(localQuizMap).flat();
    return shuffle(all).slice(0, Math.min(20, all.length));
  }
  return localQuizMap[quizbookId] ? [...localQuizMap[quizbookId]] : [];
}
