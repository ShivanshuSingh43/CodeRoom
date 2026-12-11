import { Interview } from "../models/index.js";
import { notFound } from "../utils/http.js";
import type { AuthUser, Role } from "../types/index.js";

type InterviewLike = { interviewerId: unknown; candidateId?: unknown };

export function participantRole(interview: InterviewLike, user: AuthUser): Role | null {
  if (String(interview.interviewerId) === user.id && user.role === "interviewer") return "interviewer";
  if (interview.candidateId && String(interview.candidateId) === user.id && user.role === "candidate") return "candidate";
  return null;
}

/**
 * Loads an interview by roomId and verifies the caller is one of its two participants.
 * Non-participants get the same 404 as a missing room, so room ids cannot be probed.
 */
export async function loadInterviewForUser(user: AuthUser, roomId: string) {
  const interview = await Interview.findOne({ roomId });
  if (!interview) throw notFound("Interview not found");
  const role = participantRole(interview, user);
  if (!role) throw notFound("Interview not found");
  return { interview, role };
}
