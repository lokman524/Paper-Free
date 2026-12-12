import type { FastifyInstance } from "fastify";
import { prisma } from "../db.js";
import { requireAuth } from "../lib/auth.js";
import { notFound } from "../lib/errors.js";
import { serializePaper, serializeStudentQuestion, serializeSubject } from "../lib/serialize.js";

export async function contentRoutes(app: FastifyInstance) {
  app.get("/subjects", { preHandler: requireAuth }, async () => {
    const subjects = await prisma.subject.findMany({
      orderBy: { nameEn: "asc" },
      include: {
        _count: { select: { papers: { where: { published: true } } } },
      },
    });
    return { subjects: subjects.map(serializeSubject) };
  });

  app.get("/subjects/:id/papers", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const subject = await prisma.subject.findUnique({ where: { id } });
    if (!subject) throw notFound("Subject not found");

    const papers = await prisma.paper.findMany({
      where: { subjectId: id, published: true },
      orderBy: [{ year: "desc" }, { createdAt: "desc" }],
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: { select: { marks: true } },
      },
    });

    return {
      subject: serializeSubject(subject),
      papers: papers.map(serializePaper),
    };
  });

  app.get("/papers/:id", { preHandler: requireAuth }, async (request) => {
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
    if (!paper || !paper.published) throw notFound("Paper not found");

    return {
      paper: {
        ...serializePaper(paper),
        questions: paper.questions.map(serializeStudentQuestion),
      },
    };
  });

  app.get("/papers/:id/summary", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const paper = await prisma.paper.findUnique({
      where: { id },
      include: {
        subject: true,
        _count: { select: { questions: true } },
        questions: { select: { marks: true } },
      },
    });
    if (!paper || !paper.published) throw notFound("Paper not found");
    return { paper: serializePaper(paper) };
  });
}
