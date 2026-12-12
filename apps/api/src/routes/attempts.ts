import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { ensureDefaultErrorBook, requireAuth } from "../lib/auth.js";
import { AppError, badRequest, conflict, notFound } from "../lib/errors.js";
import {
  type QuestionSnapshot,
  gradeAnswer,
  isIncorrect,
  readSnapshot,
  snapshotFromQuestion,
  summarizeAttempt,
} from "../lib/score.js";
import { serializeAttempt, serializeAttemptDetail, serializeReview } from "../lib/serialize.js";
import { publicUrl } from "../lib/storage.js";

const createAttemptSchema = z.object({
  paperId: z.string(),
  mode: z.enum(["FULL", "RANGE", "RANDOM"]),
  questionIds: z.array(z.string()).optional(),
  count: z.number().int().positive().optional(),
  timerEnabled: z.boolean().default(true),
});

const answerSchema = z.object({
  selectedOptionId: z.string().nullish(),
  answerText: z.string().max(20000).nullish(),
  answerPhotoKeys: z.array(z.string().max(500)).max(5).optional(),
});

const selfMarkSchema = z.object({
  questionId: z.string(),
  awardedMarks: z.number().min(0),
});

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function getAttempt(id: string, userId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id },
    include: {
      paper: { include: { subject: true, _count: { select: { questions: true } }, questions: { select: { marks: true } } } },
      questions: { orderBy: { order: "asc" } },
    },
  });
  if (!attempt || attempt.userId !== userId) throw notFound("Attempt not found");
  return attempt;
}

async function addWrongQuestionsToErrorBook(userId: string, rows: Array<{ questionId: string; type: string; isCorrect: boolean | null; marks: number; awardedMarks: number | null }>) {
  const wrong = rows
    .filter((row) => isIncorrect(row as any))
    .map((row) => row.questionId);
  if (!wrong.length) return;
  const book = await ensureDefaultErrorBook(userId);
  await prisma.errorBookItem.createMany({
    data: [...new Set(wrong)].map((questionId) => ({
      errorBookId: book.id,
      questionId,
      source: "AUTO" as const,
    })),
    skipDuplicates: true,
  });
}

async function finalizeAttempt(attemptId: string, force = false) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { questions: true, paper: true },
  });
  if (!attempt) throw notFound("Attempt not found");

  const pending = attempt.questions.filter(
    (question) => question.type === "LONG" && !question.selfMarked
  );
  const completed = force || pending.length === 0;

  const updates = attempt.questions.map(async (question) => {
    const snapshot = readSnapshot(question.snapshot);

    if (question.type === "MC") {
      const isCorrect = Boolean(
        snapshot.correctOptionId && question.selectedOptionId === snapshot.correctOptionId
      );
      const awardedMarks = isCorrect ? question.marks : 0;
      await prisma.attemptQuestion.update({
        where: { id: question.id },
        data: { isCorrect, awardedMarks },
      });
      return;
    }

    // Leave unmarked long answers pending unless we are force-closing the attempt.
    if (!question.selfMarked && !force) return;

    const awardedMarks = question.awardedMarks ?? 0;
    await prisma.attemptQuestion.update({
      where: { id: question.id },
      data: {
        awardedMarks,
        isCorrect: awardedMarks >= question.marks,
        ...(force ? { selfMarked: true } : {}),
      },
    });
  });
  await Promise.all(updates);

  const refreshed = await prisma.attemptQuestion.findMany({ where: { attemptId } });
  const summary = summarizeAttempt(refreshed);

  const updated = await prisma.attempt.update({
    where: { id: attemptId },
    data: {
      score: summary.score,
      maxScore: summary.maxScore,
      status: completed ? "COMPLETED" : "AWAITING_SELF_MARK",
      submittedAt: completed ? attempt.submittedAt ?? new Date() : null,
    },
    include: {
      paper: { include: { subject: true, _count: { select: { questions: true } }, questions: { select: { marks: true } } } },
      questions: { orderBy: { order: "asc" } },
    },
  });

  if (completed) {
    await addWrongQuestionsToErrorBook(attempt.userId, refreshed);
  }

  return updated;
}

async function assertAttemptOpen(attemptId: string, userId: string) {
  const attempt = await getAttempt(attemptId, userId);
  if (attempt.status !== "IN_PROGRESS") {
    throw conflict("This attempt is no longer accepting answers");
  }
  if (attempt.expiresAt && Date.now() > attempt.expiresAt.getTime() + 60_000) {
    await finalizeAttempt(attempt.id, true);
    throw new AppError(409, "ATTEMPT_EXPIRED", "Time is up for this attempt");
  }
  return attempt;
}

export async function attemptRoutes(app: FastifyInstance) {
  app.post("/attempts", { preHandler: requireAuth }, async (request, reply) => {
    const body = createAttemptSchema.parse(request.body);
    const paper = await prisma.paper.findUnique({
      where: { id: body.paperId },
      include: {
        subject: true,
        questions: { include: { options: { orderBy: { order: "asc" } } }, orderBy: { order: "asc" } },
      },
    });
    if (!paper || !paper.published) throw notFound("Paper not found");
    if (!paper.questions.length) throw badRequest("This paper has no questions yet");

    let selected = paper.questions;
    if (body.mode === "RANGE") {
      if (!body.questionIds?.length) throw badRequest("Choose at least one question");
      const wanted = new Set(body.questionIds);
      selected = paper.questions.filter((question) => wanted.has(question.id));
      if (selected.length !== wanted.size) throw badRequest("Some selected questions do not belong to this paper");
    } else if (body.mode === "RANDOM") {
      const count = Math.min(body.count ?? 10, paper.questions.length);
      selected = shuffle(paper.questions).slice(0, count);
    }

    const expiresAt =
      body.timerEnabled && paper.durationMinutes > 0
        ? new Date(Date.now() + paper.durationMinutes * 60_000)
        : null;

    const maxScore = selected.reduce((sum, question) => sum + question.marks, 0);

    const attempt = await prisma.attempt.create({
      data: {
        userId: request.authUser.id,
        paperId: paper.id,
        mode: body.mode,
        expiresAt,
        maxScore,
        questions: {
          create: selected.map((question, index) => {
            const snapshot = snapshotFromQuestion(question);
            return {
              question: { connect: { id: question.id } },
              order: index,
              type: question.type,
              marks: question.marks,
              snapshot: snapshot as unknown as import("@prisma/client").Prisma.InputJsonValue,
            };
          }),
        },
      },
      include: {
        paper: { include: { subject: true, _count: { select: { questions: true } }, questions: { select: { marks: true } } } },
        questions: { orderBy: { order: "asc" } },
      },
    });

    reply.code(201);
    return { attempt: serializeAttemptDetail(attempt) };
  });

  app.get("/attempts/:id", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const attempt = await getAttempt(id, request.authUser.id);
    if (attempt.status === "IN_PROGRESS" && attempt.expiresAt && Date.now() > attempt.expiresAt.getTime() + 60_000) {
      const finalized = await finalizeAttempt(id, true);
      return { attempt: serializeAttemptDetail(finalized) };
    }
    return { attempt: serializeAttemptDetail(attempt) };
  });

  app.patch("/attempts/:id/answers/:questionId", { preHandler: requireAuth }, async (request) => {
    const { id, questionId } = request.params as { id: string; questionId: string };
    const body = answerSchema.parse(request.body);
    const attempt = await assertAttemptOpen(id, request.authUser.id);
    const row = attempt.questions.find((question) => question.questionId === questionId);
    if (!row) throw notFound("Question is not part of this attempt");
    const snapshot = readSnapshot(row.snapshot);

    if (row.type === "MC") {
      if (!body.selectedOptionId) throw badRequest("Choose an option");
      const option = snapshot.options.find((candidate) => candidate.id === body.selectedOptionId);
      if (!option) throw badRequest("That option does not belong to this question");

      const isCorrect = gradeAnswer(snapshot, body.selectedOptionId);
      const updated = await prisma.attemptQuestion.update({
        where: { id: row.id },
        data: {
          selectedOptionId: body.selectedOptionId,
          isCorrect: attempt.mode === "FULL" ? null : isCorrect,
        },
      });

      return {
        question: {
          id: updated.id,
          questionId: updated.questionId,
          selectedOptionId: updated.selectedOptionId,
            isCorrect: attempt.mode === "FULL" ? null : isCorrect,
        },
        feedback:
          attempt.mode === "FULL"
            ? null
            : {
                isCorrect,
                correctOptionId: snapshot.correctOptionId ?? null,
                correctOptionLabel:
                  snapshot.options.find((option) => option.id === snapshot.correctOptionId)?.label ?? null,
              },
      };
    }

    const updated = await prisma.attemptQuestion.update({
      where: { id: row.id },
      data: {
        answerText: body.answerText ?? null,
        ...(body.answerPhotoKeys ? { answerPhotoKeys: body.answerPhotoKeys } : {}),
      },
    });

    return { question: { id: updated.id, questionId: updated.questionId, answerText: updated.answerText, answerPhotoKeys: updated.answerPhotoKeys } };
  });

  app.get("/attempts/:id/answers/:questionId/key", { preHandler: requireAuth }, async (request) => {
    const { id, questionId } = request.params as { id: string; questionId: string };
    const attempt = await getAttempt(id, request.authUser.id);
    const row = attempt.questions.find((question) => question.questionId === questionId);
    if (!row) throw notFound("Question is not part of this attempt");
    if (row.type !== "LONG") throw badRequest("Only long-answer questions have a marking scheme");
    if (!row.answerText && !row.answerPhotoKeys.length && !row.selfMarked) {
      throw badRequest("Answer the question before viewing the marking scheme");
    }
    const snapshot = readSnapshot(row.snapshot);
    return {
      key: {
        marks: row.marks,
        modelAnswer: snapshot.modelAnswer ?? null,
        markingScheme: snapshot.markingScheme ?? null,
        answerImageUrl: publicUrl(snapshot.answerImageKey),
        schemeImageUrl: publicUrl(snapshot.schemeImageKey),
      },
    };
  });

  app.post("/attempts/:id/self-mark", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const body = selfMarkSchema.parse(request.body);
    const attempt = await getAttempt(id, request.authUser.id);
    if (attempt.status === "COMPLETED") throw conflict("This attempt is already complete");
    if (attempt.status !== "IN_PROGRESS" && attempt.status !== "AWAITING_SELF_MARK") {
      throw conflict("This attempt cannot be self-marked");
    }

    const row = attempt.questions.find((question) => question.questionId === body.questionId);
    if (!row) throw notFound("Question is not part of this attempt");
    if (row.type !== "LONG") throw badRequest("Only long-answer questions are self-marked");
    if (body.awardedMarks > row.marks) {
      throw badRequest(`You cannot award more than ${row.marks} marks`);
    }

    await prisma.attemptQuestion.update({
      where: { id: row.id },
      data: {
        awardedMarks: body.awardedMarks,
        selfMarked: true,
        isCorrect: body.awardedMarks >= row.marks,
      },
    });

    const updated = await prisma.attempt.findUnique({
      where: { id },
      include: { questions: true, paper: true },
    });
    if (!updated) throw notFound("Attempt not found");

    const pending = updated.questions.filter(
      (question) => question.type === "LONG" && !question.selfMarked
    );

    if (attempt.status === "AWAITING_SELF_MARK" && pending.length === 0) {
      const finalized = await finalizeAttempt(id);
      return { attempt: serializeAttemptDetail(finalized) };
    }

    const refreshed = await getAttempt(id, request.authUser.id);
    return { attempt: serializeAttemptDetail(refreshed) };
  });

  app.post("/attempts/:id/submit", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const attempt = await getAttempt(id, request.authUser.id);
    if (attempt.status === "COMPLETED" || attempt.status === "AWAITING_SELF_MARK") {
      return { attempt: serializeAttemptDetail(await finalizeAttemptIfNeeded(id)) };
    }

    const finalized = await finalizeAttempt(id);
    return { attempt: serializeAttemptDetail(finalized) };
  });

  app.get("/attempts/:id/review", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    let attempt = await getAttempt(id, request.authUser.id);

    if (attempt.status === "IN_PROGRESS") {
      if (attempt.expiresAt && Date.now() > attempt.expiresAt.getTime() + 60_000) {
        attempt = await finalizeAttempt(id, true);
      } else {
        throw conflict("Finish the quiz before reviewing the answers");
      }
    } else if (attempt.status === "AWAITING_SELF_MARK") {
      attempt = await finalizeAttemptIfNeeded(id);
    }

    return { attempt: serializeReview(attempt) };
  });

  app.get("/me/attempts", { preHandler: requireAuth }, async (request) => {
    const query = z
      .object({ take: z.coerce.number().int().min(1).max(100).default(30), skip: z.coerce.number().int().min(0).default(0) })
      .parse(request.query);
    const attempts = await prisma.attempt.findMany({
      where: { userId: request.authUser.id },
      orderBy: { createdAt: "desc" },
      take: query.take,
      skip: query.skip,
      include: {
        paper: { include: { subject: true, _count: { select: { questions: true } }, questions: { select: { marks: true } } } },
      },
    });
    return { attempts: attempts.map((attempt) => serializeAttempt(attempt)) };
  });

  app.get("/me/stats", { preHandler: requireAuth }, async (request) => {
    const attempts = await prisma.attempt.findMany({
      where: { userId: request.authUser.id, status: "COMPLETED" },
      include: {
        paper: {
          include: {
            subject: true,
            _count: { select: { questions: true } },
            questions: { select: { marks: true } },
          },
        },
        questions: true,
      },
      orderBy: { createdAt: "desc" },
    });

    let totalQuestions = 0;
    let correctQuestions = 0;
    let totalTimeSeconds = 0;
    const bySubject = new Map<string, { subjectId: string; nameZh: string; nameEn: string; attempts: number; total: number; correct: number }>();

    for (const attempt of attempts) {
      totalQuestions += attempt.questions.length;
      correctQuestions += attempt.questions.filter((question) => question.isCorrect).length;
      if (attempt.submittedAt) {
        totalTimeSeconds += Math.max(0, Math.round((attempt.submittedAt.getTime() - attempt.startedAt.getTime()) / 1000));
      }
      const subject = attempt.paper.subject;
      const entry = bySubject.get(subject.id) ?? {
        subjectId: subject.id,
        nameZh: subject.nameZh,
        nameEn: subject.nameEn,
        attempts: 0,
        total: 0,
        correct: 0,
      };
      entry.attempts += 1;
      entry.total += attempt.questions.length;
      entry.correct += attempt.questions.filter((question) => question.isCorrect).length;
      bySubject.set(subject.id, entry);
    }

    return {
      stats: {
        totalAttempts: attempts.length,
        completedAttempts: attempts.length,
        totalQuestions,
        correctQuestions,
        accuracy: totalQuestions ? Math.round((correctQuestions / totalQuestions) * 100) : 0,
        totalTimeSeconds,
        bySubject: [...bySubject.values()].map((entry) => ({
          subjectId: entry.subjectId,
          nameZh: entry.nameZh,
          nameEn: entry.nameEn,
          attempts: entry.attempts,
          accuracy: entry.total ? Math.round((entry.correct / entry.total) * 100) : 0,
        })),
        recentAttempts: attempts.slice(0, 5).map((attempt) => serializeAttempt(attempt)),
      },
    };
  });
}

async function finalizeAttemptIfNeeded(attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { questions: true, paper: true },
  });
  if (!attempt) throw notFound("Attempt not found");
  const pending = attempt.questions.filter(
    (question) => question.type === "LONG" && !question.selfMarked
  );
  if (attempt.status === "COMPLETED") {
    return prisma.attempt.findUnique({
      where: { id: attemptId },
      include: {
        paper: { include: { subject: true, _count: { select: { questions: true } }, questions: { select: { marks: true } } } },
        questions: { orderBy: { order: "asc" } },
      },
    }) as any;
  }
  if (pending.length === 0) return finalizeAttempt(attemptId);
  return attempt;
}
