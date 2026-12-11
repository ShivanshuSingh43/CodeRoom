import { LANGUAGE_KEYS, type LanguageKey } from "../config/languages.js";

// NOTE: runtime constants live here for the server. shared/types mirrors the
// same values as pure types for the client. Keep the two in sync.
export const ROLES = ["interviewer", "candidate"] as const;
export type Role = (typeof ROLES)[number];

export { LANGUAGE_KEYS, type LanguageKey };

export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const TOPICS = [
  "arrays", "strings", "binary-search", "recursion", "linked-lists", "stack", "queue",
  "trees", "graphs", "dynamic-programming", "greedy", "sorting", "hashing",
] as const;
export type Topic = (typeof TOPICS)[number];

export const INTERVIEW_STATUSES = ["scheduled", "live", "completed", "cancelled", "expired"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const RECOMMENDATIONS = ["strong_hire", "hire", "no_hire", "strong_no_hire", "undecided"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

/** Events the browser may report. Server-generated types are listed separately. */
export const CLIENT_ACTIVITY_TYPES = [
  "tab_hidden", "tab_visible", "window_blur", "window_focus",
  "copy", "paste", "fullscreen_entered", "fullscreen_exited",
] as const;
export const SERVER_ACTIVITY_TYPES = [
  "participant_joined", "participant_left", "frequent_tab_switching", "large_paste",
] as const;
export const ACTIVITY_TYPES = [...CLIENT_ACTIVITY_TYPES, ...SERVER_ACTIVITY_TYPES] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type ClientActivityType = (typeof CLIENT_ACTIVITY_TYPES)[number];

export const SEVERITIES = ["info", "low", "medium", "high"] as const;
export type Severity = (typeof SEVERITIES)[number];

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
