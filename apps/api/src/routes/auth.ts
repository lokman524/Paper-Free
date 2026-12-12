import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import {
  ensureDefaultErrorBook,
  hashPassword,
  issueRefreshToken,
  requireAuth,
  revokeRefreshToken,
  rotateRefreshToken,
  serializeUser,
  signAccessToken,
  verifyPassword,
} from "../lib/auth.js";
import { badRequest, conflict, unauthorized } from "../lib/errors.js";
import { gradeAnswer, readSnapshot, snapshotFromQuestion, summarizeAttempt } from "../lib/score.js";

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1).max(80),
  classCode: z.string().trim().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({ refreshToken: z.string().min(10) });

const updateMeSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  preferredLanguage: z.enum(["ZH_HK", "EN"]).optional(),
  avatarKey: z.string().max(500).optional().nullable(),
});

const mergeSchema = z.object({
  errorBooks: z
    .array(
      z.object({
        clientId: z.string(),
        name: z.string().min(1).max(120),
        isDefault: z.boolean().optional(),
        questionIds: z.array(z.string()).default([]),
      })
    )
    .default([]),
  attempts: z
    .array(
      z.object({
        clientId: z.string(),
        paperId: z.string(),
        mode: z.enum(["FULL", "RANGE", "RANDOM"]),
        startedAt: z.string().datetime().optional(),
        submittedAt: z.string().datetime().optional(),
        answers: z
          .array(
            z.object({
              questionId: z.string(),
              selectedOptionId: z.string().nullish(),
              answerText: z.string().nullish(),
              answerPhotoKeys: z.array(z.string()).default([]),
              awardedMarks: z.number().nullish(),
              selfMarked: z.boolean().default(false),
            })
          )
          .default([]),
      })
    )
    .default([]),
});

async function authResponse(request: any, user: any) {
  const refresh = await issueRefreshToken(user.id);
  return {
    user: serializeUser(user),
    accessToken: signAccessToken(request, user),
    refreshToken: refresh.token,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const body = registerSchema.parse(request.body);
    const email = body.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict("An account with that email already exists");

    let classToJoin = null;
    if (body.classCode) {
      classToJoin = await prisma.class.findUnique({
        where: { joinCode: body.classCode.toUpperCase() },
      });
      if (!classToJoin) throw badRequest("That class code is not valid");
    }

    const user = await prisma.user.create({
      data: {
        email,
        name: body.name.trim(),
        passwordHash: await hashPassword(body.password),
        role: "STUDENT",
      },
    });

    await ensureDefaultErrorBook(user.id);
    if (classToJoin) {
      await prisma.enrollment.create({
        data: { classId: classToJoin.id, studentId: user.id },
      });
    }

    reply.code(201);
    return authResponse(request, user);
  });

  app.post("/auth/guest", async (request, reply) => {
    const id = randomUUID();
    const user = await prisma.user.create({
      data: {
        email: `guest_${id}@paperfree.local`,
        name: "Guest",
        passwordHash: await hashPassword(randomUUID()),
        role: "STUDENT",
        isGuest: true,
      },
    });
    await ensureDefaultErrorBook(user.id);
    reply.code(201);
    return authResponse(request, user);
  });

  app.post("/auth/upgrade-guest", { preHandler: requireAuth }, async (request) => {
    if (!request.authUser.isGuest) throw badRequest("This account is not a guest account");
    const body = z
      .object({
        email: z.string().email(),
        password: z.string().min(8, "Password must be at least 8 characters"),
        name: z.string().min(1).max(80),
        classCode: z.string().trim().optional(),
      })
      .parse(request.body);

    const email = body.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict("An account with that email already exists");

    let classToJoin = null;
    if (body.classCode) {
      classToJoin = await prisma.class.findUnique({
        where: { joinCode: body.classCode.toUpperCase() },
      });
      if (!classToJoin) throw badRequest("That class code is not valid");
    }

    const user = await prisma.user.update({
      where: { id: request.authUser.id },
      data: {
        email,
        name: body.name.trim(),
        passwordHash: await hashPassword(body.password),
        isGuest: false,
      },
    });

    if (classToJoin) {
      await prisma.enrollment.upsert({
        where: { classId_studentId: { classId: classToJoin.id, studentId: user.id } },
        update: {},
        create: { classId: classToJoin.id, studentId: user.id },
      });
    }

    return authResponse(request, user);
  });

  app.post("/auth/login", async (request) => {
    const body = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase().trim() },
    });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      throw unauthorized("Wrong email or password");
    }
    await ensureDefaultErrorBook(user.id);
    return authResponse(request, user);
  });

  app.post("/auth/refresh", async (request) => {
    const body = refreshSchema.parse(request.body);
    const { user, refreshToken } = await rotateRefreshToken(body.refreshToken);
    return {
      user: serializeUser(user),
      accessToken: signAccessToken(request, user),
      refreshToken,
    };
  });

  app.post("/auth/logout", async (request) => {
    const body = refreshSchema.parse(request.body);
    await revokeRefreshToken(body.refreshToken);
    return { ok: true };
  });

  app.get("/me", { preHandler: requireAuth }, async (request) => {
    return { user: serializeUser(request.authUser) };
  });

  app.patch("/me", { preHandler: requireAuth }, async (request) => {
    const body = updateMeSchema.parse(request.body);
    const user = await prisma.user.update({
      where: { id: request.authUser.id },
      data: body,
    });
    return { user: serializeUser(user) };
  });

  app.post("/me/merge-guest", { preHandler: requireAuth }, async (request) => {
    const body = mergeSchema.parse(request.body);
    const userId = request.authUser.id;
    const defaultBook = await ensureDefaultErrorBook(userId);
    let mergedAttempts = 0;
    let mergedBooks = 0;

    for (const book of body.errorBooks) {
      const existingBook = await prisma.errorBook.findFirst({
        where: { clientId: book.clientId, userId },
      });
      const created =
        existingBook ??
        (await prisma.errorBook.create({
          data: {
            clientId: book.clientId,
            userId,
            name: book.name,
            isDefault: false,
          },
        }));
      mergedBooks += 1;

      const validQuestions = await prisma.question.findMany({
        where: { id: { in: book.questionIds } },
        select: { id: true },
      });
      if (validQuestions.length) {
        await prisma.errorBookItem.createMany({
          data: validQuestions.map((question) => ({
            errorBookId: created.id,
            questionId: question.id,
            source: "MANUAL" as const,
          })),
          skipDuplicates: true,
        });
      }
    }

    for (const guestAttempt of body.attempts) {
      const existing = await prisma.attempt.findFirst({
        where: { clientId: guestAttempt.clientId, userId },
      });
      if (existing) continue;

      const paper = await prisma.paper.findUnique({
        where: { id: guestAttempt.paperId },
        include: { questions: { include: { options: true } } },
      });
      if (!paper) continue;

      const answerMap = new Map(guestAttempt.answers.map((answer) => [answer.questionId, answer]));
      const selectedQuestions = paper.questions
        .filter((question) => answerMap.has(question.id))
        .sort((a, b) => a.order - b.order);

      if (!selectedQuestions.length) continue;

      const attempt = await prisma.attempt.create({
        data: {
          clientId: guestAttempt.clientId,
          userId,
          paperId: paper.id,
          mode: guestAttempt.mode,
          status: "COMPLETED",
          startedAt: guestAttempt.startedAt ? new Date(guestAttempt.startedAt) : new Date(),
          submittedAt: guestAttempt.submittedAt ? new Date(guestAttempt.submittedAt) : new Date(),
        },
      });

      const rows = selectedQuestions.map((question, index) => {
        const answer = answerMap.get(question.id)!;
        const snapshot = snapshotFromQuestion(question);
        const isCorrect = gradeAnswer(snapshot, answer.selectedOptionId, answer.awardedMarks);
        return {
          attemptId: attempt.id,
          questionId: question.id,
          order: index,
          type: question.type,
          marks: question.marks,
          snapshot: snapshot as unknown as import("@prisma/client").Prisma.InputJsonValue,
          selectedOptionId: answer.selectedOptionId ?? null,
          answerText: answer.answerText ?? null,
          answerPhotoKeys: answer.answerPhotoKeys,
          awardedMarks:
            question.type === "MC"
              ? isCorrect
                ? question.marks
                : 0
              : answer.awardedMarks ?? 0,
          selfMarked: question.type === "LONG" ? answer.selfMarked : true,
          isCorrect,
        };
      });

      await prisma.attemptQuestion.createMany({ data: rows });

      const stored = await prisma.attemptQuestion.findMany({ where: { attemptId: attempt.id } });
      const summary = summarizeAttempt(stored);
      await prisma.attempt.update({
        where: { id: attempt.id },
        data: {
          score: summary.score,
          maxScore: summary.maxScore,
        },
      });

      const wrongIds = stored
        .filter((row) => row.type === "MC" ? row.isCorrect === false : (row.awardedMarks ?? 0) < row.marks)
        .map((row) => row.questionId);

      if (wrongIds.length) {
        await prisma.errorBookItem.createMany({
          data: wrongIds.map((questionId) => ({
            errorBookId: defaultBook.id,
            questionId,
            source: "AUTO" as const,
          })),
          skipDuplicates: true,
        });
      }
      mergedAttempts += 1;
    }

    return { ok: true, mergedAttempts, mergedBooks };
  });

  app.delete("/me", { preHandler: requireAuth }, async (request) => {
    await prisma.user.delete({ where: { id: request.authUser.id } });
    return { ok: true };
  });

  app.get("/me/classes", { preHandler: requireAuth }, async (request) => {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: request.authUser.id },
      include: { class: { include: { teacher: true, _count: { select: { enrollments: true } } } } },
    });
    if (!enrollments.length) return { classes: [] };
    return {
      classes: enrollments.map((enrollment) => ({
        id: enrollment.class.id,
        name: enrollment.class.name,
        joinCode: enrollment.class.joinCode,
        teacherName: enrollment.class.teacher?.name ?? null,
        studentCount: enrollment.class._count.enrollments,
      })),
    };
  });

}
