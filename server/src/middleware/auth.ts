import type { RequestHandler } from "express";
import { User } from "../models/User.js";
import { verifyToken } from "../utils/jwt.js";
import { asyncHandler, forbidden, unauthorized } from "../utils/http.js";
import type { AuthUser, Role } from "../types/index.js";

/** Resolves a bearer token to a live user (shared by HTTP and Socket.IO). */
export async function authenticateToken(token: string | undefined): Promise<AuthUser> {
  if (!token) throw unauthorized();
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw unauthorized("Invalid or expired session");
  }
  const user = await User.findById(payload.sub).select("name email role tokenVersion");
  if (!user || user.tokenVersion !== payload.tv) throw unauthorized("Session is no longer valid");
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  req.user = await authenticateToken(token);
  next();
});

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden("This action is not available for your role"));
    next();
  };
