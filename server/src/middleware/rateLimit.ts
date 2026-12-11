import rateLimit from "express-rate-limit";

const body = (message: string) => ({ error: { code: "RATE_LIMITED", message } });

/** Brute-force protection on login/register (per IP). */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: body("Too many attempts. Try again in a few minutes."),
});

/** Generic API limiter (per IP). */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: body("Too many requests. Slow down."),
});

/** Per-user limiter for code submission; mounted after requireAuth. */
export const submitLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? "anonymous",
  message: body("Too many submissions. Wait a minute."),
});
