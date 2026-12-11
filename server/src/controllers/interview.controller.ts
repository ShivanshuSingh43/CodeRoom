import type { Request, Response } from "express";
import { CodeSubmission, Evaluation, Interview, InterviewSession, Problem } from "../models/index.js";
import { loadInterviewForUser } from "../services/access.service.js";
import * as svc from "../services/interview.service.js";
import { withRefs } from "../services/interview.service.js";
import { listActivity, getActivitySummary } from "../services/activity.service.js";
import { exampleCases, hiddenCases, runCases, withInterviewLock } from "../services/execution.service.js";
import { loadProblemWithHidden } from "../services/problem.service.js";
import { toEvaluationDTO } from "../services/evaluation.service.js";
import { toInterviewDTO, toProblemDTO, toSubmissionDTO } from "../services/dto.js";
import { emitToInterview } from "../sockets/io.js";
import { badRequest, conflict, forbidden, param } from "../utils/http.js";

async function ownInterview(req: Request) {
  const { interview, role } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  if (role !== "interviewer") throw forbidden("Only the interviewer can do this");
  return interview;
}

export async function create(req: Request, res: Response) {
  const doc = await svc.createInterview(req.user!, req.body);
  res.status(201).json({ interview: toInterviewDTO(doc, "interviewer") });
}

export async function list(req: Request, res: Response) {
  const rows = await svc.listInterviews(req.user!, req.query.status as string | undefined);
  res.json({ interviews: rows.map((r: any) => toInterviewDTO(r, req.user!.role)) });
}

export async function join(req: Request, res: Response) {
  const doc = await svc.joinInterview(req.user!, req.body.roomId, req.body.inviteCode);
  res.json({ interview: toInterviewDTO(doc, req.user!.role) });
}

export async function getOne(req: Request, res: Response) {
  const { interview, role } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  const populated = await withRefs(Interview.findById(interview._id));
  const problem = interview.currentProblemId ? await Problem.findById(interview.currentProblemId) : null;
  const session = await InterviewSession.findOne({ interviewId: interview._id }).select("language revision");
  res.json({
    interview: toInterviewDTO(populated, role),
    problem: problem ? toProblemDTO(problem) : null,
    session: session ? { language: session.language, revision: session.revision } : null,
    viewerRole: role,
  });
}

export async function update(req: Request, res: Response) {
  const interview = await ownInterview(req);
  await svc.updateInterview(String(interview._id), req.body);
  res.json({ interview: toInterviewDTO(await withRefs(Interview.findById(interview._id)), "interviewer") });
}

export async function start(req: Request, res: Response) {
  const interview = await ownInterview(req);
  await svc.startInterview(String(interview._id));
  res.json({ interview: toInterviewDTO(await withRefs(Interview.findById(interview._id)), "interviewer") });
}

export async function end(req: Request, res: Response) {
  const interview = await ownInterview(req);
  await svc.endInterview(String(interview._id), "interviewer");
  res.json({ interview: toInterviewDTO(await withRefs(Interview.findById(interview._id)), "interviewer") });
}

export async function cancel(req: Request, res: Response) {
  const interview = await ownInterview(req);
  await svc.cancelInterview(String(interview._id));
  res.json({ interview: toInterviewDTO(await withRefs(Interview.findById(interview._id)), "interviewer") });
}

export async function activity(req: Request, res: Response) {
  const interview = await ownInterview(req);
  const id = String(interview._id);
  res.json({
    events: await listActivity(id),
    summary: await getActivitySummary(id, interview.settings?.activityWeights as Record<string, unknown>),
  });
}

export async function getNotes(req: Request, res: Response) {
  const interview = await ownInterview(req);
  const s = await InterviewSession.findOne({ interviewId: interview._id }).select("privateNotes");
  res.json({ notes: s?.privateNotes ?? "" });
}

export async function putNotes(req: Request, res: Response) {
  const interview = await ownInterview(req);
  await InterviewSession.updateOne({ interviewId: interview._id }, { $set: { privateNotes: req.body.notes } }, { upsert: false });
  // After the interview ends the evaluation owns the notes.
  await Evaluation.updateOne({ interviewId: interview._id }, { $set: { interviewerNotes: req.body.notes } });
  res.json({ ok: true });
}

export async function listSubmissions(req: Request, res: Response) {
  const { interview } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  const rows = await CodeSubmission.find({ interviewId: interview._id }).sort({ submittedAt: -1 }).limit(50);
  res.json({ submissions: rows.map(toSubmissionDTO) });
}

export async function submit(req: Request, res: Response) {
  const { interview, role } = await loadInterviewForUser(req.user!, param(req, "roomId"));
  if (role !== "candidate") throw forbidden("Only the candidate can submit a solution");
  if (interview.status !== "live") throw conflict("Submissions are only accepted during a live interview", "INVALID_STATE");

  const problem = await loadProblemWithHidden(interview.currentProblemId);
  const { code, language } = req.body;
  if (!(problem.supportedLanguages as string[]).includes(language)) throw badRequest("Language not supported for this problem");

  const interviewId = String(interview._id);
  const results = await withInterviewLock(interviewId, () =>
    runCases(code, language, [...exampleCases(problem.examples), ...hiddenCases(problem.hiddenTestCases ?? [])])
  );
  const doc = await CodeSubmission.create({
    interviewId: interview._id,
    candidateId: req.user!.id,
    problemId: problem._id,
    language,
    sourceCode: code,
    executionResults: results,
  });
  const dto = toSubmissionDTO(doc);
  // Both participants see pass/fail; hidden-case details were never part of the DTO.
  emitToInterview(interviewId, "code:result", {
    type: "submission",
    by: { id: req.user!.id, name: req.user!.name, role: req.user!.role },
    submission: { ...dto, sourceCode: undefined },
  });
  res.status(201).json({ submission: dto });
}

export async function report(req: Request, res: Response) {
  const interview = await ownInterview(req);
  const id = String(interview._id);
  const [populated, evaluation, submissions, events, summary, session, problems] = await Promise.all([
    withRefs(Interview.findById(id)),
    Evaluation.findOne({ interviewId: id }),
    CodeSubmission.find({ interviewId: id }).sort({ submittedAt: 1 }),
    listActivity(id, 1000),
    getActivitySummary(id, interview.settings?.activityWeights as Record<string, unknown>),
    InterviewSession.findOne({ interviewId: id }),
    Problem.find({ _id: { $in: interview.problemIds } }),
  ]);
  res.json({
    interview: toInterviewDTO(populated, "interviewer"),
    problems: problems.map(toProblemDTO),
    evaluation: evaluation ? toEvaluationDTO(evaluation, "interviewer") : null,
    submissions: submissions.map(toSubmissionDTO),
    activity: { events, summary },
    finalCode: session?.currentCode ?? "",
    language: session?.language ?? interview.language,
    hints: (session?.hints ?? []).map((h) => ({ text: h.text, at: h.at })),
  });
}
