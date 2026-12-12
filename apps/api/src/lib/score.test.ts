import { describe, expect, it } from "vitest";
import type { AttemptQuestion } from "@prisma/client";
import { gradeAnswer, summarizeAttempt } from "./score.js";

const snapshot = {
  prompt: "2 + 2?",
  type: "MC" as const,
  marks: 1,
  options: [
    { id: "a", order: 0, label: "3" },
    { id: "b", order: 1, label: "4" },
  ],
  correctOptionId: "b",
};

function row(overrides: Partial<AttemptQuestion>): AttemptQuestion {
  return {
    id: "row",
    attemptId: "attempt",
    questionId: "question",
    order: 0,
    type: "MC",
    marks: 1,
    snapshot: snapshot as never,
    selectedOptionId: null,
    answerText: null,
    answerPhotoKeys: [],
    awardedMarks: null,
    selfMarked: false,
    isCorrect: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as AttemptQuestion;
}

describe("scoring", () => {
  it("marks the correct MC option", () => {
    expect(gradeAnswer(snapshot, "b")).toBe(true);
    expect(gradeAnswer(snapshot, "a")).toBe(false);
  });

  it("awards partial marks for long answers", () => {
    const longSnapshot = { ...snapshot, type: "LONG" as const, marks: 4, options: [], correctOptionId: null };
    expect(gradeAnswer(longSnapshot, null, 2)).toBe(false);
    expect(gradeAnswer(longSnapshot, null, 4)).toBe(true);
  });

  it("sums MC and self-marked long answers", () => {
    const summary = summarizeAttempt([
      row({ isCorrect: true, marks: 1 }),
      row({ type: "LONG", marks: 4, awardedMarks: 2, selfMarked: true }),
    ]);
    expect(summary).toEqual({ score: 3, maxScore: 5 });
  });
});
