// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  deleteQuizbookDraft,
  hasQuizbookDraft,
  loadQuizbookDraft,
  saveQuizbookDraft,
} from "./draftService";

describe("draftService", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("saves and loads draft", () => {
    saveQuizbookDraft({
      title: "테스트",
      category: "상식",
      difficulty: "일반",
      count: 20,
      comment: "설명",
      tags: ["태그1", "태그2"],
      isPublic: true,
      quizzes: [
        {
          answer: "정답",
          hint: "힌트",
          explanation: "설명",
          category: "knowledge",
          difficulty: "normal",
          detailCategory: "",
          playTime: 60,
        },
      ],
      currentIndex: 0,
    });
    expect(hasQuizbookDraft()).toBe(true);
    const draft = loadQuizbookDraft();
    expect(draft?.title).toBe("테스트");
    expect(draft?.count).toBe(20);
    expect(draft?.comment).toBe("설명");
    expect(draft?.tags).toEqual(["태그1", "태그2"]);
    expect(draft?.isPublic).toBe(true);
    expect(draft?.quizzes?.[0]?.answer).toBe("정답");
    expect(draft?.currentIndex).toBe(0);
  });

  it("deletes draft", () => {
    saveQuizbookDraft({
      title: "삭제테스트",
      category: "과학",
      difficulty: "고급",
      count: 10,
      comment: "",
      tags: [],
      isPublic: false,
      quizzes: [],
      currentIndex: 0,
    });
    deleteQuizbookDraft();
    expect(hasQuizbookDraft()).toBe(false);
    expect(loadQuizbookDraft()).toBeNull();
  });
});
