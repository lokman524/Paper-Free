import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { hashPassword, requireRole, serializeUser } from "../lib/auth.js";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.js";
import { serializeAdminQuestion, serializePaper, serializeSubject } from "../lib/serialize.js";

const staff = requireRole("ADMIN", "TEACHER");
const adminOnly = requireRole("ADMIN");

function isAdmin(request: FastifyRequest) {
  return request.authUser.role === "ADMIN";
}

async function canEditPaper(request: FastifyRequest, paperId: string) {
  const paper = await prisma.paper.findUnique({ where: { id: paperId } });
  if (!paper) throw notFound("Paper not found");
  if (!isAdmin(request) && paper.createdById !== request.authUser.id) {
    throw forbidden("Teachers can only edit papers they created");
  }
  return paper;
}

function makeJoinCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

const subjectSchema = z.object({
  code: z.string().min(1).max(30).transform((value) => value.trim().toUpperCase()),
  nameZh: z.string().min(1).max(120),
  nameEn: z.string().min(1).max(120),
});

const paperSchema = z.object({
  subjectId: z.string(),
  titleZh: z.string().min(1).max(200),
  titleEn: z.string().min(1).max(200),
  year: z.number().int().min(1900).max(2100).nullish(),
  source: z.string().max(200).nullish(),
  durationMinutes: z.number().int().min(1).max(600).default(60),
  language: z.enum(["ZH_HK", "EN"]).default("ZH_HK"),
  markingMode: z.enum(["IMMEDIATE", "END"]).default("END"),
  published: z.boolean().default(false),
});

const optionSchema = z.object({
  label: z.string().min(1).max(1000),
  isCorrect: z.boolean().default(false),
});

const questionSchema = z.object({
  type: z.enum(["MC", "LONG"]),
  prompt: z.string().min(1),
  marks: z.number().min(0.5).max(100),
  topic: z.string().max(120).nullish(),
  language: z.enum(["ZH_HK", "EN"]).default("ZH_HK"),
  imageKey: z.string().max(500).nullish(),
  answerImageKey: z.string().max(500).nullish(),
  schemeImageKey: z.string().max(500).nullish(),
  modelAnswer: z.string().max(20000).nullish(),
  markingScheme: z.string().max(20000).nullish(),
  options: z.array(optionSchema).optional(),
});

const classSchema = z.object({
  name: z.string().min(1).max(120),
  teacherId: z.string().nullish(),
});

const userSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80),
  password: z.string().min(8),
  role: z.enum(["ADMIN", "TEACHER", "STUDENT"]).default("STUDENT"),
  classId: z.string().optional(),
});

function validateQuestionAgainstType(input: { type: "MC" | "LONG"; options?: Array<{ isCorrect: boolean }> }) {
  if (input.type === "MC") {
    const options = input.options ?? [];
    if (options.length < 2) throw badRequest("Multiple-choice questions need at least two options");
    if (options.filter((option) => option.isCorrect).length !== 1) {
      throw badRequest("Multiple-choice questions need exactly one correct option");
    }
  }
}

export async function adminRoutes(app: FastifyInstance) {
  app.get("/admin/stats", { preHandler: staff }, async (request) => {
    let scopedStudentIds: string[] | null = null;
    if (!isAdmin(request)) {
      const classes = await prisma.class.findMany({
        where: { teacherId: request.authUser.id },
        select: { id: true },
      });
      const enrollments = await prisma.enrollment.findMany({
        where: { classId: { in: classes.map((entry) => entry.id) } },
        select: { studentId: true },
      });
      scopedStudentIds = [...new Set(enrollments.map((entry) => entry.studentId))];
    }

    const userScope = scopedStudentIds ? { id: { in: scopedStudentIds } } : {};
    const attemptScope = scopedStudentIds ? { userId: { in: scopedStudentIds } } : {};
    const paperScope = isAdmin(request) ? {} : { createdById: request.authUser.id };
    const questionScope = isAdmin(request) ? {} : { paper: { createdById: request.authUser.id } };

    const [users, students, teachers, subjects, papers, questions, attempts, completedAttempts, answered, correct] =
      await Promise.all([
        prisma.user.count({ where: { isGuest: false, ...(isAdmin(request) ? {} : userScope) } }),
        prisma.user.count({ where: { role: "STUDENT", isGuest: false, ...userScope } }),
        prisma.user.count({ where: { role: "TEACHER" } }),
        prisma.subject.count(),
        prisma.paper.count({ where: paperScope }),
        prisma.question.count({ where: questionScope }),
        prisma.attempt.count({ where: attemptScope }),
        prisma.attempt.count({ where: { status: "COMPLETED", ...attemptScope } }),
        prisma.attemptQuestion.count({ where: { attempt: attemptScope } }),
        prisma.attemptQuestion.count({ where: { isCorrect: true, attempt: attemptScope } }),
      ]);

    return {
      stats: {
        users,
        students,
        teachers,
        subjects,
        papers,
        questions,
        attempts,
        completedAttempts,
        accuracy: answered ? Math.round((correct / answered) * 100) : 0,
      },
    };
  });

  app.get("/admin/subjects", { preHandler: staff }, async () => {
    const subjects = await prisma.subject.findMany({
      orderBy: { nameEn: "asc" },
      include: { _count: { select: { papers: true } } },
    });
    return { subjects: subjects.map(serializeSubject) };
  });

  app.post("/admin/subjects", { preHandler: staff }, async (request, reply) => {
    const body = subjectSchema.parse(request.body);
    const subject = await prisma.subject.create({ data: body });
    reply.code(201);
    return { subject: serializeSubject(subject) };
  });

  app.patch("/admin/subjects/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const body = subjectSchema.partial().parse(request.body);
    const subject = await prisma.subject.update({ where: { id }, data: body });
    return { subject: serializeSubject(subject) };
  });

  app.delete("/admin/subjects/:id", { preHandler: adminOnly }, async (request) => {
    const { id } = request.params as { id: string };
    const attempts = await prisma.attempt.count({ where: { paper: { subjectId: id } } });
    if (attempts > 0) {
      throw conflict("This subject has student attempts and cannot be deleted. Unpublish its papers instead.");
    }
    await prisma.subject.delete({ where: { id } });
    return { ok: true };
  });

  app.get("/admin/papers", { preHandler: staff }, async (request) => {
    const query = z.object({ subjectId: z.string().optional() }).parse(request.query);
    const papers = await prisma.paper.findMany({
      where: query.subjectId ? { subjectId: query.subjectId } : undefined,
      orderBy: [{ createdAt: "desc" }],
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: { select: { marks: true } },
      },
    });
    return { papers: papers.map(serializePaper) };
  });

  app.post("/admin/papers", { preHandler: staff }, async (request, reply) => {
    const body = paperSchema.parse(request.body);
    const subject = await prisma.subject.findUnique({ where: { id: body.subjectId } });
    if (!subject) throw notFound("Subject not found");
    const paper = await prisma.paper.create({
      data: { ...body, createdById: request.authUser.id },
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: { select: { marks: true } },
      },
    });
    reply.code(201);
    return { paper: serializePaper(paper) };
  });

  app.get("/admin/papers/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const paper = await prisma.paper.findUnique({
      where: { id },
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: {
          orderBy: { order: "asc" },
          include: { options: { orderBy: { order: "asc" } } },
        },
      },
    });
    if (!paper) throw notFound("Paper not found");
    return {
      paper: {
        ...serializePaper(paper),
        questions: paper.questions.map(serializeAdminQuestion),
      },
    };
  });

  app.patch("/admin/papers/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    await canEditPaper(request, id);
    const body = paperSchema.partial().parse(request.body);
    const paper = await prisma.paper.update({
      where: { id },
      data: body,
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: { select: { marks: true } },
      },
    });
    return { paper: serializePaper(paper) };
  });

  app.delete("/admin/papers/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    await canEditPaper(request, id);
    const attempts = await prisma.attempt.count({ where: { paperId: id } });
    if (attempts > 0) {
      throw conflict("This paper has student attempts and cannot be deleted. Unpublish it instead.");
    }
    await prisma.paper.delete({ where: { id } });
    return { ok: true };
  });

  app.post("/admin/papers/:id/questions", { preHandler: staff }, async (request, reply) => {
    const { id } = request.params as { id: string };
    await canEditPaper(request, id);
    const body = questionSchema.parse(request.body);
    validateQuestionAgainstType(body);

    const last = await prisma.question.findFirst({
      where: { paperId: id },
      orderBy: { order: "desc" },
    });

    const question = await prisma.question.create({
      data: {
        paperId: id,
        order: (last?.order ?? -1) + 1,
        type: body.type,
        prompt: body.prompt,
        marks: body.marks,
        topic: body.topic ?? null,
        language: body.language,
        imageKey: body.imageKey ?? null,
        answerImageKey: body.answerImageKey ?? null,
        schemeImageKey: body.schemeImageKey ?? null,
        modelAnswer: body.modelAnswer ?? null,
        markingScheme: body.markingScheme ?? null,
        options:
          body.type === "MC"
            ? {
                create: (body.options ?? []).map((option, index) => ({
                  order: index,
                  label: option.label,
                  isCorrect: option.isCorrect,
                })),
              }
            : undefined,
      },
      include: { options: { orderBy: { order: "asc" } } },
    });
    reply.code(201);
    return { question: serializeAdminQuestion(question) };
  });

  app.patch("/admin/questions/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw notFound("Question not found");
    await canEditPaper(request, existing.paperId);

    const body = questionSchema.partial().parse(request.body);
    const nextType = body.type ?? existing.type;

    if (nextType === "MC") {
      if (body.options) {
        validateQuestionAgainstType({ type: "MC", options: body.options });
      } else if (existing.type !== "MC") {
        throw badRequest("Multiple-choice questions need options");
      }
    }

    const question = await prisma.$transaction(async (tx) => {
      if (body.options || (body.type === "LONG" && existing.type !== "LONG")) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
      }
      return tx.question.update({
        where: { id },
        data: {
          ...(body.type ? { type: body.type } : {}),
          ...(body.prompt !== undefined ? { prompt: body.prompt } : {}),
          ...(body.marks !== undefined ? { marks: body.marks } : {}),
          ...(body.topic !== undefined ? { topic: body.topic } : {}),
          ...(body.language ? { language: body.language } : {}),
          ...(body.imageKey !== undefined ? { imageKey: body.imageKey } : {}),
          ...(body.answerImageKey !== undefined ? { answerImageKey: body.answerImageKey } : {}),
          ...(body.schemeImageKey !== undefined ? { schemeImageKey: body.schemeImageKey } : {}),
          ...(body.modelAnswer !== undefined ? { modelAnswer: body.modelAnswer } : {}),
          ...(body.markingScheme !== undefined ? { markingScheme: body.markingScheme } : {}),
          ...(body.options
            ? {
                options: {
                  create: body.options.map((option, index) => ({
                    order: index,
                    label: option.label,
                    isCorrect: option.isCorrect,
                  })),
                },
              }
            : {}),
        },
        include: { options: { orderBy: { order: "asc" } } },
      });
    });

    return { question: serializeAdminQuestion(question) };
  });

  app.delete("/admin/questions/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.question.findUnique({ where: { id } });
    if (!existing) throw notFound("Question not found");
    await canEditPaper(request, existing.paperId);
    const attempts = await prisma.attemptQuestion.count({ where: { questionId: id } });
    if (attempts > 0) {
      throw conflict("This question has been attempted by students and cannot be deleted.");
    }
    await prisma.question.delete({ where: { id } });
    return { ok: true };
  });

  app.post("/admin/papers/:id/questions/reorder", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    await canEditPaper(request, id);
    const body = z.object({ questionIds: z.array(z.string()) }).parse(request.body);
    const questions = await prisma.question.findMany({ where: { paperId: id }, select: { id: true } });
    const allowed = new Set(questions.map((question) => question.id));
    if (body.questionIds.some((questionId) => !allowed.has(questionId))) {
      throw badRequest("Question list contains a question from another paper");
    }
    await prisma.$transaction(
      body.questionIds.map((questionId, index) =>
        prisma.question.update({ where: { id: questionId }, data: { order: index } })
      )
    );
    return { ok: true };
  });

  app.get("/admin/classes", { preHandler: staff }, async (request) => {
    const classes = await prisma.class.findMany({
      where: isAdmin(request) ? undefined : { teacherId: request.authUser.id },
      orderBy: { createdAt: "desc" },
      include: {
        teacher: true,
        _count: { select: { enrollments: true } },
      },
    });
    return {
      classes: classes.map((entry) => ({
        id: entry.id,
        name: entry.name,
        joinCode: entry.joinCode,
        teacherId: entry.teacherId,
        teacherName: entry.teacher?.name ?? null,
        studentCount: entry._count.enrollments,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  });

  app.post("/admin/classes", { preHandler: staff }, async (request, reply) => {
    const body = classSchema.parse(request.body);
    const teacherId = isAdmin(request) ? body.teacherId ?? null : request.authUser.id;
    let joinCode = makeJoinCode();
    while (await prisma.class.findUnique({ where: { joinCode } })) joinCode = makeJoinCode();
    const created = await prisma.class.create({
      data: { name: body.name, teacherId, joinCode },
      include: { teacher: true, _count: { select: { enrollments: true } } },
    });
    reply.code(201);
    return {
      class: {
        id: created.id,
        name: created.name,
        joinCode: created.joinCode,
        teacherId: created.teacherId,
        teacherName: created.teacher?.name ?? null,
        studentCount: created._count.enrollments,
        createdAt: created.createdAt.toISOString(),
      },
    };
  });

  app.patch("/admin/classes/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();
    const body = classSchema.partial().parse(request.body);
    const updated = await prisma.class.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(isAdmin(request) && body.teacherId !== undefined ? { teacherId: body.teacherId } : {}),
      },
      include: { teacher: true, _count: { select: { enrollments: true } } },
    });
    return {
      class: {
        id: updated.id,
        name: updated.name,
        joinCode: updated.joinCode,
        teacherId: updated.teacherId,
        teacherName: updated.teacher?.name ?? null,
        studentCount: updated._count.enrollments,
        createdAt: updated.createdAt.toISOString(),
      },
    };
  });

  app.delete("/admin/classes/:id", { preHandler: adminOnly }, async (request) => {
    const { id } = request.params as { id: string };
    await prisma.class.delete({ where: { id } });
    return { ok: true };
  });

  app.post("/admin/classes/:id/rotate-code", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();
    let joinCode = makeJoinCode();
    while (await prisma.class.findUnique({ where: { joinCode } })) joinCode = makeJoinCode();
    const updated = await prisma.class.update({ where: { id }, data: { joinCode } });
    return { joinCode: updated.joinCode };
  });

  app.get("/admin/classes/:id/students", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();
    const enrollments = await prisma.enrollment.findMany({
      where: { classId: id },
      include: { student: true },
      orderBy: { joinedAt: "asc" },
    });
    return { students: enrollments.map((enrollment) => serializeUser(enrollment.student)) };
  });

  app.post("/admin/classes/:id/students", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();
    const body = z.object({ email: z.string().email() }).parse(request.body);
    const student = await prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
    if (!student) throw notFound("No student with that email");
    if (student.role !== "STUDENT") throw badRequest("That account is not a student");
    await prisma.enrollment.create({ data: { classId: id, studentId: student.id } });
    return { student: serializeUser(student) };
  });

  app.delete("/admin/classes/:id/students/:studentId", { preHandler: staff }, async (request) => {
    const { id, studentId } = request.params as { id: string; studentId: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();
    await prisma.enrollment.deleteMany({ where: { classId: id, studentId } });
    return { ok: true };
  });

  app.get("/admin/users", { preHandler: staff }, async (request) => {
    const query = z
      .object({ role: z.enum(["ADMIN", "TEACHER", "STUDENT"]).optional(), search: z.string().optional() })
      .parse(request.query);

    let scopedStudentIds: string[] | null = null;
    if (!isAdmin(request)) {
      const classes = await prisma.class.findMany({
        where: { teacherId: request.authUser.id },
        select: { id: true },
      });
      const enrollments = await prisma.enrollment.findMany({
        where: { classId: { in: classes.map((entry) => entry.id) } },
        select: { studentId: true },
      });
      scopedStudentIds = [...new Set(enrollments.map((entry) => entry.studentId))];
    }

    const users = await prisma.user.findMany({
      where: {
        isGuest: false,
        ...(scopedStudentIds ? { id: { in: scopedStudentIds }, role: "STUDENT" as const } : {}),
        ...(!scopedStudentIds && query.role ? { role: query.role } : {}),
        ...(query.search
          ? {
              OR: [
                { email: { contains: query.search, mode: "insensitive" } },
                { name: { contains: query.search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return { users: users.map(serializeUser) };
  });

  app.post("/admin/users", { preHandler: adminOnly }, async (request, reply) => {
    const body = userSchema.parse(request.body);
    const email = body.email.toLowerCase().trim();
    if (await prisma.user.findUnique({ where: { email } })) throw conflict("Email already in use");
    const user = await prisma.user.create({
      data: {
        email,
        name: body.name.trim(),
        passwordHash: await hashPassword(body.password),
        role: body.role,
      },
    });
    if (body.classId && body.role === "STUDENT") {
      await prisma.enrollment.create({ data: { classId: body.classId, studentId: user.id } });
    }
    reply.code(201);
    return { user: serializeUser(user) };
  });

  app.post("/admin/users/:id/reset-password", { preHandler: adminOnly }, async (request) => {
    const { id } = request.params as { id: string };
    const body = z.object({ password: z.string().min(8) }).parse(request.body);
    await prisma.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(body.password) },
    });
    await prisma.refreshToken.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  });

  app.patch("/admin/users/:id/role", { preHandler: adminOnly }, async (request) => {
    const { id } = request.params as { id: string };
    const body = z.object({ role: z.enum(["ADMIN", "TEACHER", "STUDENT"]) }).parse(request.body);
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) throw notFound("User not found");

    if (existing.role === "ADMIN" && body.role !== "ADMIN") {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN", isGuest: false } });
      if (adminCount <= 1) throw conflict("You cannot demote the last admin account.");
    }

    const user = await prisma.user.update({ where: { id }, data: { role: body.role } });
    return { user: serializeUser(user) };
  });

  app.get("/admin/analytics/classes/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const existing = await prisma.class.findUnique({ where: { id } });
    if (!existing) throw notFound("Class not found");
    if (!isAdmin(request) && existing.teacherId !== request.authUser.id) throw forbidden();

    const enrollments = await prisma.enrollment.findMany({
      where: { classId: id },
      include: { student: true },
    });
    const studentIds = enrollments.map((enrollment) => enrollment.studentId);
    const attempts = await prisma.attempt.findMany({
      where: { userId: { in: studentIds }, status: "COMPLETED" },
      include: { paper: { include: { subject: true } }, questions: true },
      orderBy: { createdAt: "desc" },
    });

    const perStudent = new Map<string, { id: string; name: string; email: string; attempts: number; answered: number; correct: number }>();
    for (const enrollment of enrollments) {
      perStudent.set(enrollment.studentId, {
        id: enrollment.student.id,
        name: enrollment.student.name,
        email: enrollment.student.email,
        attempts: 0,
        answered: 0,
        correct: 0,
      });
    }
    for (const attempt of attempts) {
      const entry = perStudent.get(attempt.userId);
      if (!entry) continue;
      entry.attempts += 1;
      entry.answered += attempt.questions.length;
      entry.correct += attempt.questions.filter((question) => question.isCorrect).length;
    }

    return {
      class: { id: existing.id, name: existing.name, joinCode: existing.joinCode },
      students: [...perStudent.values()].map((entry) => ({
        ...entry,
        accuracy: entry.answered ? Math.round((entry.correct / entry.answered) * 100) : 0,
      })),
      totals: {
        attempts: attempts.length,
        answered: attempts.reduce((sum, attempt) => sum + attempt.questions.length, 0),
        correct: attempts.reduce(
          (sum, attempt) => sum + attempt.questions.filter((question) => question.isCorrect).length,
          0
        ),
      },
    };
  });

  app.get("/admin/analytics/students/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const student = await prisma.user.findUnique({ where: { id } });
    if (!student) throw notFound("Student not found");

    if (!isAdmin(request)) {
      const enrollment = await prisma.enrollment.findFirst({
        where: { studentId: id, class: { teacherId: request.authUser.id } },
      });
      if (!enrollment) throw forbidden("This student is not in one of your classes");
    }
    const attempts = await prisma.attempt.findMany({
      where: { userId: id },
      include: { paper: { include: { subject: true } }, questions: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return {
      student: serializeUser(student),
      attempts: attempts.map((attempt) => ({
        id: attempt.id,
        paperTitle: attempt.paper.titleEn || attempt.paper.titleZh,
        subject: attempt.paper.subject.nameEn,
        status: attempt.status,
        score: attempt.score,
        maxScore: attempt.maxScore,
        answered: attempt.questions.length,
        correct: attempt.questions.filter((question) => question.isCorrect).length,
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
      })),
    };
  });

  app.get("/admin/export/papers/:id", { preHandler: staff }, async (request) => {
    const { id } = request.params as { id: string };
    const paper = await prisma.paper.findUnique({
      where: { id },
      include: {
        subject: true,
        questions: {
          orderBy: { order: "asc" },
          include: { options: { orderBy: { order: "asc" } } },
        },
      },
    });
    if (!paper) throw notFound("Paper not found");
    return {
      subject: { code: paper.subject.code, nameZh: paper.subject.nameZh, nameEn: paper.subject.nameEn },
      paper: {
        titleZh: paper.titleZh,
        titleEn: paper.titleEn,
        year: paper.year,
        source: paper.source,
        durationMinutes: paper.durationMinutes,
        language: paper.language,
        markingMode: paper.markingMode,
      },
      questions: paper.questions.map((question) => ({
        type: question.type,
        prompt: question.prompt,
        marks: question.marks,
        topic: question.topic,
        language: question.language,
        imageKey: question.imageKey,
        answerImageKey: question.answerImageKey,
        schemeImageKey: question.schemeImageKey,
        modelAnswer: question.modelAnswer,
        markingScheme: question.markingScheme,
        options: question.options.map((option) => ({ label: option.label, isCorrect: option.isCorrect })),
      })),
    };
  });

  app.post("/admin/import/questions", { preHandler: staff }, async (request) => {
    const body = z
      .object({
        paperId: z.string(),
        questions: z.array(questionSchema),
      })
      .parse(request.body);
    await canEditPaper(request, body.paperId);
    body.questions.forEach(validateQuestionAgainstType);

    const last = await prisma.question.findFirst({
      where: { paperId: body.paperId },
      orderBy: { order: "desc" },
    });
    let order = (last?.order ?? -1) + 1;
    let imported = 0;

    for (const question of body.questions) {
      await prisma.question.create({
        data: {
          paperId: body.paperId,
          order: order++,
          type: question.type,
          prompt: question.prompt,
          marks: question.marks,
          topic: question.topic ?? null,
          language: question.language,
          imageKey: question.imageKey ?? null,
          answerImageKey: question.answerImageKey ?? null,
          schemeImageKey: question.schemeImageKey ?? null,
          modelAnswer: question.modelAnswer ?? null,
          markingScheme: question.markingScheme ?? null,
          options:
            question.type === "MC"
              ? {
                  create: (question.options ?? []).map((option, index) => ({
                    order: index,
                    label: option.label,
                    isCorrect: option.isCorrect,
                  })),
                }
              : undefined,
        },
      });
      imported += 1;
    }

    return { imported };
  });
}
