import type { NextFunction, Request, RequestHandler, Response } from "express";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
  }
}

export const badRequest = (m: string, code?: string) => new HttpError(400, m, code);
export const unauthorized = (m = "Authentication required") => new HttpError(401, m, "UNAUTHORIZED");
export const forbidden = (m = "You do not have access to this resource", code = "FORBIDDEN") => new HttpError(403, m, code);
export const notFound = (m = "Not found") => new HttpError(404, m, "NOT_FOUND");
export const conflict = (m: string, code?: string) => new HttpError(409, m, code ?? "CONFLICT");

/** Route param as a plain string (Express 5 typings allow string | string[]). */
export const param = (req: Request, name: string): string => {
  const v = req.params[name] as string | string[] | undefined;
  return (Array.isArray(v) ? v[0] : v) ?? "";
};

/** Express 4 does not catch rejected promises; this forwards them to the error handler. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
