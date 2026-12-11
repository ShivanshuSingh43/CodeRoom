import { timingSafeEqual } from "node:crypto";
import { Interview, InterviewSession, Problem } from "../models/index.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/http.js";
import { generateInviteCode, generateRoomId } from "../utils/ids.js";
import { emitToInterview } from "../sockets/io.js";
import * as editor from "./editor.service.js";
import { createOrRefreshDraft } from "./evaluation.service.js";
import { getAccessibleProblem } from "./problem.service.js";
import { toProblemDTO } from "./dto.js";
import type { AuthUser } from "../types/index.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const withRefs = (q: any) =>
  q
    .populate("interviewerId", "name")
    .populate("candidateId", "name email")
    .populate("currentProblemId", "title difficulty topics isCustom");

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export async function createInterview(user: AuthUser, input: Record<string, any>) {
  const problemIds: string[] = [...new Set<string>(input.problemIds ?? [])];
  if (problemIds.length) {
    const ok = await Problem.countDocuments({
      _id: { $in: problemIds },
      $or: [{ isCustom: false }, { createdBy: user.id }],
    });
    if (ok !== problemIds.length) throw badRequest("One or more selected problems are unavailable");
  }
  const s = input.settings ?? {};
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const doc = await Interview.create({
        interviewerId: user.id,
        candidateEmail: input.candidateEmail ?? null,
        roomId: generateRoomId(),
        inviteCode: generateInviteCode(),
        title: input.title,
        description: input.description,
        scheduledAt: input.scheduledAt ?? null,
        durationMinutes: input.durationMinutes,
        difficulty: input.difficulty,
        language: input.language,
        problemIds,
        currentProblemId: problemIds[0] ?? null,
        settings: {
          monitoringEnabled: s.monitoringEnabled ?? true,
          requireFullscreen: s.requireFullscreen ?? false,
          candidateCanEdit: s.candidateCanEdit ?? true,
          activityWeights: s.activityWeights ?? {},
        },
      });
      return withRefs(Interview.findById(doc._id));
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // roomId collision: retry
    }
  }
  throw conflict("Could not allocate a unique room id, please retry");
}

export async function listInterviews(user: AuthUser, status?: string) {
  const filter: Record<string, unknown> =
    user.role === "interviewer"
      ? { interviewerId: user.id }
      : { $or: [{ candidateId: user.id }, { candidateId: null, candidateEmail: user.email }] };
  if (status) filter.status = status;
  return withRefs(Interview.find(filter).sort({ scheduledAt: -1, createdAt: -1 }).limit(200));
}

export async function joinInterview(user: AuthUser, roomId: string, inviteCode?: string) {
  const interview = await Interview.findOne({ roomId });
  if (!interview) throw notFound("Interview not found");

  if (user.role === "interviewer") {
    if (String(interview.interviewerId) !== user.id) throw forbidden("This interview belongs to another interviewer");
  } else {
    if (["completed", "cancelled", "expired"].includes(interview.status)) throw conflict("This interview has ended", "INTERVIEW_ENDED");
    if (interview.candidateId) {
      if (String(interview.candidateId) !== user.id) throw forbidden("This interview room is full", "ROOM_FULL");
    } else {
      const emailMatch = Boolean(interview.candidateEmail) && interview.candidateEmail === user.email;
      const codeOk = Boolean(inviteCode) && safeEqual(inviteCode!, interview.inviteCode);
      if (interview.candidateEmail && !emailMatch) {
        throw forbidden("This invitation was issued to a different email address", "WRONG_INVITEE");
      }
      if (!emailMatch && !codeOk) throw forbidden("A valid invitation is required to join", "INVITE_REQUIRED");
      // Atomic claim: if two people race, exactly one wins.
      const claimed = await Interview.findOneAndUpdate(
        { _id: interview._id, candidateId: null },
        { $set: { candidateId: user.id } },
        { new: true }
      );
      if (!claimed) throw forbidden("This interview room is full", "ROOM_FULL");
    }
  }
  return withRefs(Interview.findById(interview._id));
}

export async function startInterview(interviewId: string) {
  const updated = await Interview.findOneAndUpdate(
    { _id: interviewId, status: "scheduled" },
    { $set: { status: "live", startedAt: new Date() } },
    { new: true }
  );
  if (!updated) throw conflict("Only a scheduled interview can be started", "INVALID_STATE");
  await editor.ensureSession(updated as any);
  await InterviewSession.updateOne({ interviewId: updated._id }, { $set: { status: "live", startTime: updated.startedAt } });
  emitToInterview(String(updated._id), "interview:start", {
    startedAt: updated.startedAt,
    endsAt: new Date(updated.startedAt!.getTime() + updated.durationMinutes * 60_000),
  });
  return updated;
}

export async function endInterview(interviewId: string, reason: "interviewer" | "time_expired") {
  // Atomic transition: concurrent end requests cannot both create the evaluation.
  const ended = await Interview.findOneAndUpdate(
    { _id: interviewId, status: "live" },
    { $set: { status: "completed", endedAt: new Date(), endReason: reason } },
    { new: true }
  );
  if (!ended) throw conflict("Only a live interview can be ended", "INVALID_STATE");
  await editor.release(interviewId);
  await InterviewSession.updateOne({ interviewId }, { $set: { status: "ended", endTime: ended.endedAt } });
  const evaluation = await createOrRefreshDraft(ended);
  emitToInterview(interviewId, "interview:end", { endedAt: ended.endedAt, reason });
  return { interview: ended, evaluation };
}

export async function cancelInterview(interviewId: string) {
  const cancelled = await Interview.findOneAndUpdate(
    { _id: interviewId, status: "scheduled" },
    { $set: { status: "cancelled", endedAt: new Date(), endReason: "cancelled" } },
    { new: true }
  );
  if (!cancelled) throw conflict("Only a scheduled interview can be cancelled (end a live one instead)", "INVALID_STATE");
  emitToInterview(interviewId, "interview:end", { endedAt: cancelled.endedAt, reason: "cancelled" });
  return cancelled;
}

export async function updateInterview(interviewId: string, input: Record<string, any>) {
  const set: Record<string, unknown> = {};
  for (const k of ["title", "description", "durationMinutes", "scheduledAt"]) if (input[k] !== undefined) set[k] = input[k];
  for (const [k, v] of Object.entries(input.settings ?? {})) if (v !== undefined) set[`settings.${k}`] = v;
  const updated = await Interview.findOneAndUpdate(
    { _id: interviewId, status: { $in: ["scheduled", "live"] } },
    { $set: set },
    { new: true }
  );
  if (!updated) throw conflict("Finished interviews cannot be edited", "INVALID_STATE");
  // Never broadcast interviewer-only configuration (activityWeights) to the candidate.
  const s = updated.settings;
  emitToInterview(interviewId, "settings:update", {
    settings: {
      editorLocked: s?.editorLocked ?? false,
      candidateCanEdit: s?.candidateCanEdit ?? true,
      monitoringEnabled: s?.monitoringEnabled ?? true,
      requireFullscreen: s?.requireFullscreen ?? false,
    },
  });
  return updated;
}

/** Live permission changes (lock / candidate edit). Callers broadcast the specific event. */
export async function setEditorSettings(interviewId: string, patch: { editorLocked?: boolean; candidateCanEdit?: boolean }) {
  const set: Record<string, boolean> = {};
  if (patch.editorLocked !== undefined) set["settings.editorLocked"] = patch.editorLocked;
  if (patch.candidateCanEdit !== undefined) set["settings.candidateCanEdit"] = patch.candidateCanEdit;
  const updated = await Interview.findOneAndUpdate({ _id: interviewId, status: "live" }, { $set: set }, { new: true });
  if (!updated) throw conflict("Editor settings can only change during a live interview", "INVALID_STATE");
  return updated.settings;
}

export async function changeProblem(interview: any, interviewerId: string, problemId: string) {
  const problem = await getAccessibleProblem({ id: interviewerId }, problemId);
  const previous = interview.currentProblemId;
  await Interview.updateOne(
    { _id: interview._id },
    { $set: { currentProblemId: problem._id }, $addToSet: { problemIds: problem._id } }
  );
  await editor.ensureSession(interview);
  const codeReset = await editor.resetToStarterIfPristine(String(interview._id), previous, problem._id);
  return { problem: toProblemDTO(problem), codeReset };
}

/** Housekeeping: auto-end overdue live interviews and expire stale scheduled ones. */
export async function expireStale(now = new Date()) {
  const GRACE_MS = 15 * 60_000;
  const live = await Interview.find({ status: "live", startedAt: { $ne: null } }).select("startedAt durationMinutes");
  for (const i of live) {
    if (i.startedAt!.getTime() + i.durationMinutes * 60_000 + GRACE_MS < now.getTime()) {
      await endInterview(String(i._id), "time_expired").catch((e) => console.error("[expiry] end failed:", e.message));
    }
  }
  const cutoff = new Date(now.getTime() - 48 * 3600_000);
  await Interview.updateMany(
    { status: "scheduled", $or: [{ scheduledAt: { $lt: cutoff } }, { scheduledAt: null, createdAt: { $lt: cutoff } }] },
    { $set: { status: "expired", endedAt: now } }
  );
}
