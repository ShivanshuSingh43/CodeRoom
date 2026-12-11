import type { Request, Response } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { getLanguageHealthSummary } from "../services/languages.service.js";

export function health(_req: Request, res: Response) {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({
    status: dbUp ? "ok" : "degraded",
    database: dbUp ? "up" : "down",
    // Reports configuration only; nothing here claims the external services are reachable.
    execution: env.executionConfigured ? "configured" : "not_configured",
    video: env.livekitConfigured ? "configured" : "not_configured",
    languages: getLanguageHealthSummary(),
    timestamp: new Date().toISOString(),
  });
}
