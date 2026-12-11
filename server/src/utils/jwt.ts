import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import type { Role } from "../types/index.js";

export interface TokenPayload {
  sub: string;
  role: Role;
  tv: number; // tokenVersion; incrementing it on logout revokes all earlier tokens
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  if (typeof decoded === "string" || typeof decoded.sub !== "string") throw new Error("Malformed token");
  return decoded as unknown as TokenPayload;
}
