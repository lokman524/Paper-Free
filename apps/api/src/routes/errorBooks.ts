import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../db.js";
import { ensureDefaultErrorBook, requireAuth } from "../lib/auth.js";
import { badRequest, forbidden, notFound } from "../lib/errors.js";
import { serializeErrorBook } from "../lib/serialize.js";

const createSchema = z.object({ name: z.string().min(1).max(120) });
const updateSchema = z.object({ name: z.string().min(1).max(120) });
const addItemsSchema = z.object({
  questionIds: z.array(z.string()).min(1),
  source: z.enum(["AUTO", "MANUAL"]).default("MANUAL"),
});

async function ownedBook(id: string, userId: string) {
  const book = await prisma.errorBook.findUnique({ where: { id } });
  if (!book) throw notFound("Error book not found");
  if (book.userId !== userId) throw forbidden();
  return book;
}

export async function errorBookRoutes(app: FastifyInstance) {
  app.get("/me/error-books", { preHandler: requireAuth }, async (request) => {
    await ensureDefaultErrorBook(request.authUser.id);
    const books = await prisma.errorBook.findMany({
      where: { userId: request.authUser.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      include: { _count: { select: { items: true } } },
    });
    return { errorBooks: books.map((book) => serializeErrorBook(book)) };
  });

  app.get("/me/error-books/:id", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    await ownedBook(id, request.authUser.id);
    const book = await prisma.errorBook.findUnique({
      where: { id },
      include: {
        _count: { select: { items: true } },
        items: {
          orderBy: { addedAt: "desc" },
          include: {
            question: {
              include: {
                options: { orderBy: { order: "asc" } },
                paper: { select: { id: true, titleZh: true, titleEn: true } },
              },
            },
          },
        },
      },
    });
    return { errorBook: serializeErrorBook(book, true) };
  });

  app.post("/me/error-books", { preHandler: requireAuth }, async (request, reply) => {
    const body = createSchema.parse(request.body);
    const book = await prisma.errorBook.create({
      data: { userId: request.authUser.id, name: body.name.trim() },
      include: { _count: { select: { items: true } } },
    });
    reply.code(201);
    return { errorBook: serializeErrorBook(book) };
  });

  app.patch("/me/error-books/:id", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const body = updateSchema.parse(request.body);
    await ownedBook(id, request.authUser.id);
    const book = await prisma.errorBook.update({
      where: { id },
      data: { name: body.name.trim() },
      include: { _count: { select: { items: true } } },
    });
    return { errorBook: serializeErrorBook(book) };
  });

  app.delete("/me/error-books/:id", { preHandler: requireAuth }, async (request) => {
    const { id } = request.params as { id: string };
    const book = await ownedBook(id, request.authUser.id);
    if (book.isDefault) throw badRequest("The default error book cannot be deleted");
    await prisma.errorBook.delete({ where: { id } });
    return { ok: true };
  });

  app.post("/me/error-books/:id/items", { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = addItemsSchema.parse(request.body);
    await ownedBook(id, request.authUser.id);

    const questions = await prisma.question.findMany({
      where: { id: { in: body.questionIds } },
      select: { id: true },
    });
    if (questions.length !== new Set(body.questionIds).size) {
      throw badRequest("Some questions no longer exist");
    }

    await prisma.errorBookItem.createMany({
      data: questions.map((question) => ({
        errorBookId: id,
        questionId: question.id,
        source: body.source,
      })),
      skipDuplicates: true,
    });

    const book = await prisma.errorBook.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    reply.code(201);
    return { errorBook: serializeErrorBook(book) };
  });

  app.delete("/me/error-books/:id/items/:questionId", { preHandler: requireAuth }, async (request) => {
    const { id, questionId } = request.params as { id: string; questionId: string };
    await ownedBook(id, request.authUser.id);
    await prisma.errorBookItem.deleteMany({ where: { errorBookId: id, questionId } });
    const book = await prisma.errorBook.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    return { errorBook: serializeErrorBook(book) };
  });
}
