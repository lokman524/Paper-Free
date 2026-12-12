import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import { ZodError } from "zod";
import { corsOrigins, env } from "./env.js";
import { AppError } from "./lib/errors.js";
import { authRoutes } from "./routes/auth.js";
import { contentRoutes } from "./routes/content.js";
import { attemptRoutes } from "./routes/attempts.js";
import { errorBookRoutes } from "./routes/errorBooks.js";
import { uploadRoutes } from "./routes/uploads.js";
import { adminRoutes } from "./routes/admin.js";

export async function buildApp() {
  const app = Fastify({
    bodyLimit: 5 * 1024 * 1024,
    logger:
      env.NODE_ENV === "development"
        ? {
            transport: {
              target: "pino-pretty",
              options: { colorize: true, translateTime: "SYS:standard", ignore: "pid,hostname" },
            },
          }
        : true,
  });

  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
  });

  await app.register(rateLimit, {
    max: 300,
    timeWindow: "1 minute",
  });

  await app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        error: {
          code: "VALIDATION_ERROR",
          message: "Some fields are invalid",
          details: error.flatten(),
        },
      });
    }

    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({
        error: { code: error.code, message: error.message, details: error.details },
      });
    }

    if ((error as any).code === "P2002") {
      return reply.code(409).send({
        error: { code: "CONFLICT", message: "That record already exists." },
      });
    }

    if ((error as any).statusCode && (error as any).statusCode < 500) {
      return reply.code((error as any).statusCode).send({
        error: { code: "REQUEST_ERROR", message: (error as Error).message },
      });
    }

    request.log.error(error as Error);
    return reply.code(500).send({
      error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." },
    });
  });

  app.get("/health", async () => ({
    ok: true,
    service: "paper-free-api",
    time: new Date().toISOString(),
  }));

  await app.register(
    async (api) => {
      await api.register(authRoutes);
      await api.register(contentRoutes);
      await api.register(attemptRoutes);
      await api.register(errorBookRoutes);
      await api.register(uploadRoutes);
      await api.register(adminRoutes);
    },
    { prefix: "/v1" }
  );

  return app;
}
