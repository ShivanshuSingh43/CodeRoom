import type { Request, Response } from "express";
import { Evaluation, Interview } from "../models/index.js";
import { loadInterviewForUser } from "../services/access.service.js";
import { createOrRefreshDraft, toEvaluationDTO } from "../services/evaluation.service.js";
import { conflict, forbidden, notFound, param } from "../utils/http.js";

export async function getOne(req: Request, res: Response) {
  const { interview, role } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  const ev = await Evaluation.findOne({ interviewId: interview._id });
  if (!ev) throw notFound("No evaluation exists for this interview yet");
  // For candidates an unshared evaluation is indistinguishable from a missing one.
  if (role === "candidate" && !ev.sharedWithCandidate) throw notFound("No evaluation has been shared with you");
  res.json({ evaluation: toEvaluationDTO(ev, role) });
}

export async function save(req: Request, res: Response) {
  const { interview, role } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  if (role !== "interviewer") throw forbidden("Only the interviewer can evaluate");
  if (interview.status !== "completed") throw conflict("Evaluate after the interview has ended", "INVALID_STATE");

  const existing = (await Evaluation.findOne({ interviewId: interview._id })) ?? (await createOrRefreshDraft(interview));
  const b = req.body;
  const set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b.ratings ?? {})) if (v !== undefined) set[`ratings.${k}`] = v;
  for (const k of ["overallRating", "recommendation", "interviewerNotes", "feedback", "status"]) if (b[k] !== undefined) set[k] = b[k];
  if (b.sharedWithCandidate !== undefined) {
    set.sharedWithCandidate = b.sharedWithCandidate;
    set.sharedAt = b.sharedWithCandidate ? (existing.sharedAt ?? new Date()) : null;
  }
  const ev = await Evaluation.findByIdAndUpdate(existing._id, { $set: set }, { new: true, runValidators: true });
  res.json({ evaluation: toEvaluationDTO(ev!, "interviewer") });
}

/** History: interviewers see all of theirs; candidates only evaluations shared with them. */
export async function list(req: Request, res: Response) {
  const u = req.user!;
  const filter = u.role === "interviewer" ? { interviewerId: u.id } : { candidateId: u.id, sharedWithCandidate: true };
  const rows = await Evaluation.find(filter).sort({ updatedAt: -1 }).limit(100).populate("interviewId", "title roomId endedAt status");
  res.json({
    evaluations: rows.map((e: any) => ({
      ...toEvaluationDTO(e, u.role),
      interviewId: String(e.interviewId?._id),
      interview: { title: e.interviewId?.title, roomId: e.interviewId?.roomId, endedAt: e.interviewId?.endedAt },
    })),
  });
}

export async function ensureInterviewExists(roomId: string) {
  return Interview.exists({ roomId });
}
