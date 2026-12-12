import type { AttemptQuestion, QuestionType } from "@prisma/client";

export interface QuestionSnapshot {
  prompt: string;
  type: QuestionType;
  marks: number;
  imageKey?: string | null;
  answerImageKey?: string | null;
  schemeImageKey?: string | null;
  modelAnswer?: string | null;
  markingScheme?: string | null;
  options: Array<{ id: string; order: number; label: string; isCorrect?: boolean }>;
  correctOptionId?: string | null;
}

export function snapshotFromQuestion(question: {
  prompt: string;
  type: QuestionType;
  marks: number;
  imageKey: string | null;
  answerImageKey: string | null;
  schemeImageKey: string | null;
  modelAnswer: string | null;
  markingScheme: string | null;
  options: Array<{ id: string; order: number; label: string; isCorrect: boolean }>;
}): QuestionSnapshot {
  const correct = question.options.find((option) => option.isCorrect) ?? null;
  return {
    prompt: question.prompt,
    type: question.type,
    marks: question.marks,
    imageKey: question.imageKey,
    answerImageKey: question.answerImageKey,
    schemeImageKey: question.schemeImageKey,
    modelAnswer: question.modelAnswer,
    markingScheme: question.markingScheme,
    options: question.options.map((option) => ({
      id: option.id,
      order: option.order,
      label: option.label,
      isCorrect: option.isCorrect,
    })),
    correctOptionId: correct?.id ?? null,
  };
}

export function readSnapshot(value: unknown): QuestionSnapshot {
  return value as QuestionSnapshot;
}

export function gradeAnswer(
  snapshot: QuestionSnapshot,
  selectedOptionId?: string | null,
  awardedMarks?: number | null
): boolean {
  if (snapshot.type === "MC") {
    return Boolean(snapshot.correctOptionId && selectedOptionId === snapshot.correctOptionId);
  }
  return typeof awardedMarks === "number" && awardedMarks >= snapshot.marks;
}

export function awardedForQuestion(question: AttemptQuestion): number {
  if (question.type === "MC") return question.isCorrect ? question.marks : 0;
  return question.awardedMarks ?? 0;
}

export function summarizeAttempt(questions: AttemptQuestion[]) {
  return questions.reduce(
    (acc, question) => {
      acc.maxScore += question.marks;
      acc.score += awardedForQuestion(question);
      return acc;
    },
    { score: 0, maxScore: 0 }
  );
}

export function isIncorrect(question: AttemptQuestion): boolean {
  if (question.type === "MC") return question.isCorrect === false;
  return (question.awardedMarks ?? 0) < question.marks;
}
