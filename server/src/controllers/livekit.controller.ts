import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { loadInterviewForUser } from "../services/access.service.js";
import { createLivekitToken } from "../services/livekit.service.js";
import { conflict } from "../utils/http.js";

export function config(_req: Request, res: Response) {
  res.json({ configured: env.livekitConfigured });
}

export async function token(req: Request, res: Response) {
  // Membership check: only the two participants of this exact room can obtain a token for it.
  const { interview } = await loadInterviewForUser(req.user!, req.body.roomId);
  if (!["scheduled", "live"].includes(interview.status)) throw conflict("This interview has ended", "INTERVIEW_ENDED");
  res.json(await createLivekitToken(req.user!, interview.roomId));
}
