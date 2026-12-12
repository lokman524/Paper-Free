import { createHash, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { Role, User } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "../db.js";
import { env } from "../env.js";
import { forbidden, unauthorized } from "./errors.js";
import { publicUrl } from "./storage.js";

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueRefreshToken(userId: string) {
  const token = randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

export async function rotateRefreshToken(token: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw unauthorized("Refresh token is invalid or expired");
  }

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const next = await issueRefreshToken(stored.userId);
  return { user: stored.user, refreshToken: next.token };
}

export async function revokeRefreshToken(token: string) {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isGuest: user.isGuest,
    avatarKey: user.avatarKey,
    avatarUrl: publicUrl(user.avatarKey),
    preferredLanguage: user.preferredLanguage,
    createdAt: user.createdAt.toISOString(),
  };
}

export function signAccessToken(request: FastifyRequest, user: User) {
  return request.server.jwt.sign(
    { sub: user.id, role: user.role },
    { expiresIn: env.ACCESS_TOKEN_TTL }
  );
}

export async function requireAuth(request: FastifyRequest, _reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    throw unauthorized();
  }

  const user = await prisma.user.findUnique({ where: { id: request.user.sub } });
  if (!user) throw unauthorized("Account no longer exists");
  request.authUser = user;
}

export function requireRole(...roles: Role[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    await requireAuth(request, reply);
    if (!roles.includes(request.authUser.role)) {
      throw forbidden();
    }
  };
}

export async function ensureDefaultErrorBook(userId: string) {
  const existing = await prisma.errorBook.findFirst({
    where: { userId, isDefault: true },
  });
  if (existing) return existing;
  return prisma.errorBook.create({
    data: { userId, name: "錯題簿 / Mistakes", isDefault: true },
  });
}

export function isUniqueConstraintError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "code" in error && (error as { code: string }).code === "P2002"
  );
}
