import { env } from "../config/env.js";
import type { Role } from "../types/index.js";

/* Serializers: raw Mongoose documents are never returned to clients. */

type Any = Record<string, any>; // populated Mongoose docs / lean objects

export function toUserDTO(u: Any) {
  return {
    id: String(u._id ?? u.id),
    name: u.name,
    email: u.email,
    role: u.role,
    profile: u.profile ?? {},
    createdAt: u.createdAt,
  };
}

const refId = (v: Any | null | undefined) => (v ? String(v._id ?? v.id ?? v) : null);

export function toProblemDTO(p: Any) {
  const starter = p.starterCode instanceof Map ? Object.fromEntries(p.starterCode) : (p.starterCode ?? {});
  return {
    id: String(p._id ?? p.id),
    slug: p.slug,
    title: p.title,
    description: p.description,
    difficulty: p.difficulty,
    topics: p.topics ?? [],
    constraints: p.constraints ?? [],
    inputFormat: p.inputFormat ?? "",
    outputFormat: p.outputFormat ?? "",
    examples: p.examples ?? [],
    expectedComplexity: p.expectedComplexity ?? { time: "", space: "" },
    supportedLanguages: p.supportedLanguages ?? [],
    starterCode: starter,
    isCustom: Boolean(p.isCustom),
    hiddenTestCaseCount: p.hiddenCount ?? 0,
    // hiddenTestCases are intentionally never serialised.
  };
}

export function toProblemSummaryDTO(p: Any) {
  return {
    id: String(p._id ?? p.id),
    title: p.title,
    difficulty: p.difficulty,
    topics: p.topics ?? [],
    isCustom: Boolean(p.isCustom),
  };
}

export function inviteUrl(roomId: string, inviteCode: string): string {
  const base = env.clientOrigins[0] ?? "http://localhost:5173";
  return `${base}/join/${roomId}?code=${inviteCode}`;
}

export function toInterviewDTO(i: Any, viewerRole: Role) {
  const interviewer = i.interviewerId;
  const candidate = i.candidateId;
  const isInterviewer = viewerRole === "interviewer";
  return {
    id: String(i._id ?? i.id),
    roomId: i.roomId,
    title: i.title,
    description: i.description,
    status: i.status,
    scheduledAt: i.scheduledAt,
    durationMinutes: i.durationMinutes,
    difficulty: i.difficulty,
    language: i.language,
    startedAt: i.startedAt,
    endedAt: i.endedAt,
    endReason: i.endReason,
    createdAt: i.createdAt,
    interviewer: interviewer ? { id: refId(interviewer), name: interviewer.name ?? undefined } : null,
    candidate: candidate && candidate.name ? { id: refId(candidate), name: candidate.name, email: candidate.email } : null,
    candidateAssigned: Boolean(i.candidateId),
    currentProblem: i.currentProblemId && i.currentProblemId.title ? toProblemSummaryOrNull(i.currentProblemId) : null,
    problemIds: (i.problemIds ?? []).map((p: Any) => refId(p)),
    settings: {
      editorLocked: i.settings?.editorLocked ?? false,
      candidateCanEdit: i.settings?.candidateCanEdit ?? true,
      monitoringEnabled: i.settings?.monitoringEnabled ?? true,
      requireFullscreen: i.settings?.requireFullscreen ?? false,
      ...(isInterviewer ? { activityWeights: i.settings?.activityWeights ?? {} } : {}),
    },
    // Invite material is for the interviewer only.
    ...(isInterviewer
      ? { candidateEmail: i.candidateEmail ?? null, inviteCode: i.inviteCode, inviteUrl: inviteUrl(i.roomId, i.inviteCode) }
      : {}),
  };
}

function toProblemSummaryOrNull(p: Any) {
  return toProblemSummaryDTO(p);
}

export function toSubmissionDTO(s: Any) {
  const r = s.executionResults ?? {};
  return {
    id: String(s._id),
    interviewId: String(s.interviewId),
    candidateId: String(s.candidateId),
    problemId: s.problemId ? String(s.problemId) : null,
    language: s.language,
    sourceCode: s.sourceCode,
    submittedAt: s.submittedAt,
    results: {
      passed: r.passed ?? 0,
      total: r.total ?? 0,
      hiddenPassed: r.hiddenPassed ?? 0,
      hiddenTotal: r.hiddenTotal ?? 0,
      compileError: r.compileError ?? null,
      cases: (r.cases ?? []).map((c: Any) => ({
        label: c.label,
        isHidden: c.isHidden,
        passed: c.passed,
        status: c.status,
        timeMs: c.timeMs,
        memoryKb: c.memoryKb,
        ...(c.isHidden ? {} : { input: c.input, expected: c.expected, actual: c.actual, stderr: c.stderr }),
      })),
    },
  };
}
