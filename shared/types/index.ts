// Pure types shared with the client (mirrors server/src/types and the REST/socket payloads).
// Keep in sync with server/src/types/index.ts.
export type Role = "interviewer" | "candidate";
export type LanguageKey = string;
export type Language = LanguageKey;
export interface LanguageInfo {
  key: LanguageKey;
  label: string;
  monacoId: string;
  executable: boolean;
  judge0Name?: string;
  reason?: string;
}
export type Difficulty = "easy" | "medium" | "hard";
export type InterviewStatus = "scheduled" | "live" | "completed" | "cancelled" | "expired";
export type Severity = "info" | "low" | "medium" | "high";
export type Recommendation = "strong_hire" | "hire" | "no_hire" | "strong_no_hire" | "undecided";

export type ClientActivityType =
  | "tab_hidden" | "tab_visible" | "window_blur" | "window_focus"
  | "copy" | "paste" | "fullscreen_entered" | "fullscreen_exited";
export type ActivityType = ClientActivityType | "participant_joined" | "participant_left" | "frequent_tab_switching" | "large_paste";

export interface User { id: string; name: string; email: string; role: Role; profile: Record<string, unknown>; createdAt: string }

export interface ProblemSummary { id: string; title: string; difficulty: Difficulty; topics: string[]; isCustom: boolean }
export interface Problem extends ProblemSummary {
  slug: string; description: string; constraints: string[]; inputFormat: string; outputFormat: string;
  examples: { input: string; output: string; explanation?: string }[];
  expectedComplexity: { time: string; space: string };
  supportedLanguages: Language[]; starterCode: Partial<Record<Language, string>>;
  hiddenTestCaseCount: number; // the tests themselves are never sent to the client
}

export interface InterviewSettings {
  editorLocked: boolean; candidateCanEdit: boolean; monitoringEnabled: boolean; requireFullscreen: boolean;
  activityWeights?: Record<string, number>; // interviewer only
}
export interface Interview {
  id: string; roomId: string; title: string; description: string; status: InterviewStatus;
  scheduledAt: string | null; durationMinutes: number; difficulty: Difficulty; language: Language;
  startedAt: string | null; endedAt: string | null; endReason: string | null; createdAt: string;
  interviewer: { id: string; name?: string } | null;
  candidate: { id: string; name: string; email: string } | null;
  candidateAssigned: boolean; currentProblem: ProblemSummary | null; problemIds: string[];
  settings: InterviewSettings;
  // interviewer only:
  candidateEmail?: string | null; inviteCode?: string; inviteUrl?: string;
}

export interface ActivityEvent { id: string; type: ActivityType; label: string; kind: "observed" | "inferred"; severity: Severity; timestamp: string; metadata: Record<string, number> }
export interface ActivitySummary {
  counts: Record<string, number>; total: number; attentionScore: number;
  attentionLevel: "low" | "moderate" | "elevated"; disclaimer: string;
}

export interface CaseResult {
  label: string; isHidden: boolean; passed: boolean; status: string; timeMs: number | null; memoryKb: number | null;
  input?: string; expected?: string; actual?: string; stderr?: string; // never present for hidden cases
}
export interface RunSummary { passed: number; total: number; hiddenPassed: number; hiddenTotal: number; compileError: string | null; cases: CaseResult[] }
export interface CustomRunResult { mode: "custom"; statusId: number; status: string; stdout: string; stderr: string; compileOutput: string; timeMs: number | null; memoryKb: number | null }
export interface RunResult { examples: RunSummary | null; custom: CustomRunResult | null }

export interface EditorSnapshot { code: string; language: Language; revision: number; authorId: string | null; reason?: "join" | "edit" | "language" | "problem" }

export interface Participant { userId: string; name: string; role: Role }
export interface RoomState {
  interview: Interview; problem: Problem | null; editor: EditorSnapshot; participants: Participant[]; serverTime: string;
}

/** Client -> server socket events (all acknowledged with { ok, error? }). */
export interface ClientToServerEvents {
  "interview:join": (p: { roomId: string; monitoringConsent?: boolean }) => void;
  "interview:leave": () => void;
  "interview:start": () => void;
  "interview:end": () => void;
  "editor:update": (p: { code: string; baseRevision?: number; language?: Language }) => void;
  "editor:language": (p: { language: Language }) => void;
  "editor:lock": () => void;
  "editor:unlock": () => void;
  "editor:permissions": (p: { candidateCanEdit: boolean }) => void;
  "problem:change": (p: { problemId: string }) => void;
  "hint:send": (p: { text: string }) => void;
  "activity:event": (p: { type: ClientActivityType; metadata?: { length?: number; lines?: number } }) => void;
  "code:run": (p: { code?: string; stdin?: string; language?: Language }) => void;
}

/** Server -> client socket events. */
export interface ServerToClientEvents {
  "participant:joined": (p: Participant) => void;
  "participant:left": (p: Participant) => void;
  "interview:start": (p: { startedAt: string; endsAt: string }) => void;
  "interview:end": (p: { endedAt: string; reason: string }) => void;
  "editor:sync": (p: EditorSnapshot) => void;
  "editor:lock": (p: { locked: true }) => void;
  "editor:unlock": (p: { locked: false }) => void;
  "editor:permissions": (p: { candidateCanEdit: boolean }) => void;
  "settings:update": (p: { settings: InterviewSettings }) => void;
  "problem:change": (p: { problem: Problem; codeReset: boolean }) => void;
  "hint:received": (p: { text: string; at: string }) => void;
  "activity:notification": (p: { event: ActivityEvent; summary?: ActivitySummary }) => void; // interviewer only
  "code:running": (p: { by: Participant & { id: string }; mode: "run" }) => void;
  "code:result": (p: { type: "run" | "submission" | "error"; by: unknown; [k: string]: unknown }) => void;
}
