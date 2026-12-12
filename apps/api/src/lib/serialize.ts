import { publicUrl } from "./storage.js";
import { readSnapshot } from "./score.js";

export function serializeSubject(subject: any) {
  return {
    id: subject.id,
    code: subject.code,
    nameZh: subject.nameZh,
    nameEn: subject.nameEn,
    paperCount: subject._count?.papers,
  };
}

export function serializePaper(paper: any) {
  return {
    id: paper.id,
    subjectId: paper.subjectId,
    subject: paper.subject ? serializeSubject(paper.subject) : undefined,
    titleZh: paper.titleZh,
    titleEn: paper.titleEn,
    year: paper.year,
    source: paper.source,
    durationMinutes: paper.durationMinutes,
    language: paper.language,
    markingMode: paper.markingMode,
    published: paper.published,
    questionCount: paper._count?.questions ?? paper.questions?.length ?? 0,
    totalMarks: Array.isArray(paper.questions)
      ? paper.questions.reduce((sum: number, question: any) => sum + question.marks, 0)
      : 0,
  };
}

export function serializeStudentQuestion(question: any) {
  return {
    id: question.id,
    order: question.order,
    type: question.type,
    prompt: question.prompt,
    language: question.language,
    marks: question.marks,
    topic: question.topic,
    imageUrl: publicUrl(question.imageKey),
    options: (question.options ?? []).map((option: any) => ({
      id: option.id,
      order: option.order,
      label: option.label,
    })),
  };
}

export function serializeAdminQuestion(question: any) {
  return {
    ...serializeStudentQuestion(question),
    imageKey: question.imageKey,
    answerImageKey: question.answerImageKey,
    schemeImageKey: question.schemeImageKey,
    answerImageUrl: publicUrl(question.answerImageKey),
    schemeImageUrl: publicUrl(question.schemeImageKey),
    modelAnswer: question.modelAnswer,
    markingScheme: question.markingScheme,
    options: (question.options ?? []).map((option: any) => ({
      id: option.id,
      order: option.order,
      label: option.label,
      isCorrect: option.isCorrect,
    })),
  };
}

export function serializeAttempt(attempt: any, includePaper = true) {
  return {
    id: attempt.id,
    paperId: attempt.paperId,
    paper: includePaper && attempt.paper ? serializePaper(attempt.paper) : undefined,
    mode: attempt.mode,
    status: attempt.status,
    startedAt: attempt.startedAt.toISOString(),
    expiresAt: attempt.expiresAt?.toISOString() ?? null,
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    score: attempt.score,
    maxScore: attempt.maxScore,
  };
}

export function serializeAttemptQuestion(attemptQuestion: any) {
  const snapshot = readSnapshot(attemptQuestion.snapshot);
  return {
    id: attemptQuestion.id,
    questionId: attemptQuestion.questionId,
    order: attemptQuestion.order,
    type: attemptQuestion.type,
    prompt: snapshot.prompt,
    marks: snapshot.marks,
    imageUrl: publicUrl(snapshot.imageKey),
    options: snapshot.options.map((option) => ({
      id: option.id,
      order: option.order,
      label: option.label,
    })),
    selectedOptionId: attemptQuestion.selectedOptionId,
    answerText: attemptQuestion.answerText,
    answerPhotoKeys: attemptQuestion.answerPhotoKeys,
    answerPhotoUrls: (attemptQuestion.answerPhotoKeys ?? []).map((key: string) => publicUrl(key)),
    awardedMarks: attemptQuestion.awardedMarks,
    selfMarked: attemptQuestion.selfMarked,
    isCorrect: attemptQuestion.isCorrect,
  };
}

export function serializeAttemptDetail(attempt: any) {
  return {
    ...serializeAttempt(attempt),
    questions: (attempt.questions ?? [])
      .sort((a: any, b: any) => a.order - b.order)
      .map(serializeAttemptQuestion),
  };
}

export function serializeReviewQuestion(attemptQuestion: any) {
  const snapshot = readSnapshot(attemptQuestion.snapshot);
  const correctOption = snapshot.options.find((option) => option.id === snapshot.correctOptionId);
  return {
    ...serializeAttemptQuestion(attemptQuestion),
    modelAnswer: snapshot.modelAnswer,
    markingScheme: snapshot.markingScheme,
    answerImageUrl: publicUrl(snapshot.answerImageKey),
    schemeImageUrl: publicUrl(snapshot.schemeImageKey),
    correctOptionId: snapshot.correctOptionId ?? null,
    correctOptionLabel: correctOption?.label ?? null,
  };
}

export function serializeReview(attempt: any) {
  return {
    ...serializeAttempt(attempt),
    questions: (attempt.questions ?? [])
      .sort((a: any, b: any) => a.order - b.order)
      .map(serializeReviewQuestion),
  };
}

export function serializeErrorBook(book: any, includeItems = false) {
  return {
    id: book.id,
    name: book.name,
    isDefault: book.isDefault,
    itemCount: book._count?.items ?? book.items?.length ?? 0,
    items: includeItems
      ? (book.items ?? []).map((item: any) => ({
          id: item.id,
          questionId: item.questionId,
          source: item.source,
          addedAt: item.addedAt.toISOString(),
          question: {
            ...serializeStudentQuestion(item.question),
            paperId: item.question.paperId,
            paperTitleZh: item.question.paper.titleZh,
            paperTitleEn: item.question.paper.titleEn,
          },
        }))
      : undefined,
  };
}
