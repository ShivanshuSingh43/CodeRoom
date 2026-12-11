import type { ErrorRequestHandler, RequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { HttpError } from "../utils/http.js";
import { env } from "../config/env.js";

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found" } });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return void res.status(err.status).json({ error: { code: err.code ?? "ERROR", message: err.message, details: err.details } });
  }
  if (err instanceof ZodError) {
    return void res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    });
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return void res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid data" } });
  }
  if (err instanceof mongoose.Error.CastError) {
    return void res.status(400).json({ error: { code: "BAD_ID", message: "Invalid identifier" } });
  }
  if (err?.code === 11000) {
    return void res.status(409).json({ error: { code: "DUPLICATE", message: "Resource already exists" } });
  }
  if (err?.type === "entity.parse.failed") {
    return void res.status(400).json({ error: { code: "BAD_JSON", message: "Malformed JSON body" } });
  }
  if (err?.type === "entity.too.large") {
    return void res.status(413).json({ error: { code: "TOO_LARGE", message: "Request body too large" } });
  }

  // req.path (not the URL) so query-string tokens never reach the logs.
  console.error(`[api] ${req.method} ${req.path} -> 500`, env.isProduction ? err?.message : err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Internal server error" } });
};
