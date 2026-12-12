import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAuth } from "../lib/auth.js";
import { forbidden } from "../lib/errors.js";
import { createPresignedUpload } from "../lib/storage.js";

const schema = z.object({
  contentType: z.string().min(3),
  folder: z.enum(["questions", "answers", "schemes", "avatars", "student-answers"]).default("questions"),
  fileName: z.string().max(200).optional(),
});

export async function uploadRoutes(app: FastifyInstance) {
  app.post("/uploads/presign", { preHandler: requireAuth }, async (request) => {
    const body = schema.parse(request.body);
    const isStaff = request.authUser.role === "ADMIN" || request.authUser.role === "TEACHER";

    if (!isStaff && !["avatars", "student-answers"].includes(body.folder)) {
      throw forbidden("Only staff can upload question content");
    }

    const targetFolder =
      body.folder === "avatars"
        ? `avatars/${request.authUser.id}`
        : body.folder === "student-answers"
          ? `student-answers/${request.authUser.id}`
          : body.folder;

    return { upload: await createPresignedUpload(body.contentType, targetFolder) };
  });
}
