import { CodeSubmission, Evaluation, InterviewSession, Problem } from "../models/index.js";
import { getActivitySummary } from "./activity.service.js";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Snapshots the finished interview into an Evaluation draft (idempotent). */
export async function createOrRefreshDraft(interview: any) {
  const interviewId = String(interview._id);
  const [session, problems, latest, activity] = await Promise.all([
    InterviewSession.findOne({ interviewId }),
    Problem.find({ _id: { $in: interview.problemIds ?? [] } }).select("title"),
    CodeSubmission.findOne({ interviewId }).sort({ submittedAt: -1 }),
    getActivitySummary(interviewId, interview.settings?.activityWeights),
  ]);
  const started = interview.startedAt as Date | null;
  const ended = (interview.endedAt as Date | null) ?? new Date();
  const summary = {
    durationSeconds: started ? Math.max(0, Math.round((ended.getTime() - started.getTime()) / 1000)) : 0,
    language: session?.language ?? interview.language,
    finalCode: session?.currentCode ?? "",
    problems: problems.map((p) => ({ id: String(p._id), title: p.title })),
    testsPassed: latest?.executionResults?.passed ?? 0,
    testsTotal: latest?.executionResults?.total ?? 0,
    hintsCount: session?.hints?.length ?? 0,
    activity,
  };
  return Evaluation.findOneAndUpdate(
    { interviewId },
    {
      $setOnInsert: { interviewId, interviewerId: interview.interviewerId, interviewerNotes: session?.privateNotes ?? "" },
      $set: { candidateId: interview.candidateId ?? null, summary },
    },
    { upsert: true, new: true }
  );
}

/** Interviewer sees everything. A candidate sees only what was explicitly shared, and never private notes. */
export function toEvaluationDTO(e: any, role: "interviewer" | "candidate") {
  const base = {
    id: String(e._id),
    interviewId: String(e.interviewId),
    status: e.status,
    ratings: e.ratings ?? {},
    overallRating: e.overallRating ?? null,
    feedback: e.feedback ?? "",
    sharedWithCandidate: e.sharedWithCandidate,
    sharedAt: e.sharedAt,
    updatedAt: e.updatedAt,
  };
  if (role === "candidate") {
    return {
      ...base,
      summary: {
        durationSeconds: e.summary?.durationSeconds ?? 0,
        language: e.summary?.language ?? "",
        problems: e.summary?.problems ?? [],
        testsPassed: e.summary?.testsPassed ?? 0,
        testsTotal: e.summary?.testsTotal ?? 0,
      },
    };
  }
  return { ...base, recommendation: e.recommendation, interviewerNotes: e.interviewerNotes ?? "", summary: e.summary ?? {} };
}
