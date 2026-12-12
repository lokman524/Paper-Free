import type { Role, User } from "@prisma/client";

declare module "fastify" {
  interface FastifyRequest {
    authUser: User;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; role: Role };
    user: { sub: string; role: Role };
  }
}

export {};
