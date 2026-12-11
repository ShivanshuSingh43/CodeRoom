import { Types } from "mongoose";
import { ActivityEvent } from "../models/index.js";
import type { ActivityType, ClientActivityType, Severity } from "../types/index.js";

interface Meta { severity: Severity; weight: number; label: string; kind: "observed" | "inferred" }

/**
 * What each event means and how much it contributes to the attention score.
 * "observed" = the browser told us it happened. "inferred" = a heuristic over observed events.
 * None of these prove misconduct; legitimate reasons exist for all of them.
 */
export const ACTIVITY_META: Record<ActivityType, Meta> = {
  tab_hidden: { severity: "medium", weight: 3, label: "Browser tab hidden or window minimised", kind: "observed" },
  tab_visible: { severity: "info", weight: 0, label: "Returned to the interview tab", kind: "observed" },
  window_blur: { severity: "low", weight: 1, label: "Interview window lost focus", kind: "observed" },
  window_focus: { severity: "info", weight: 0, label: "Interview window regained focus", kind: "observed" },
  copy: { severity: "low", weight: 1, label: "Copy in the editor", kind: "observed" },
  paste: { severity: "medium", weight: 2, label: "Paste in the editor", kind: "observed" },
  fullscreen_entered: { severity: "info", weight: 0, label: "Entered fullscreen", kind: "observed" },
  fullscreen_exited: { severity: "medium", weight: 3, label: "Exited fullscreen", kind: "observed" },
  participant_joined: { severity: "info", weight: 0, label: "Joined the interview", kind: "observed" },
  participant_left: { severity: "low", weight: 0, label: "Disconnected from the interview", kind: "observed" },
  frequent_tab_switching: { severity: "high", weight: 4, label: "Repeated tab switching (inferred)", kind: "inferred" },
  large_paste: { severity: "high", weight: 4, label: "Large paste (inferred)", kind: "inferred" },
};

export const LARGE_PASTE_CHARS = 200;
export const TAB_SWITCH_STEP = 3;

export function effectiveWeights(overrides: Record<string, unknown> | undefined): Record<ActivityType, number> {
  const out = {} as Record<ActivityType, number>;
  for (const [type, meta] of Object.entries(ACTIVITY_META)) {
    const o = overrides?.[type];
    out[type as ActivityType] = typeof o === "number" && o >= 0 && o <= 20 ? o : meta.weight;
  }
  return out;
}

/** Only sizes are kept. Clipboard contents are never read or stored. */
export function sanitizeMetadata(type: ClientActivityType, raw: unknown): Record<string, number> {
  if (type !== "copy" && type !== "paste") return {};
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const clamp = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1_000_000, Math.round(v))) : 0);
  return { length: clamp(r.length), lines: clamp(r.lines) };
}

export function toActivityDTO(e: { _id: unknown; eventType: ActivityType; kind?: string; severity?: string; timestamp: Date; metadata?: unknown }) {
  return {
    id: String(e._id),
    type: e.eventType,
    label: ACTIVITY_META[e.eventType]?.label ?? e.eventType,
    kind: e.kind ?? "observed",
    severity: e.severity ?? "info",
    timestamp: e.timestamp,
    metadata: e.metadata ?? {},
  };
}

export async function recordActivity(input: {
  interviewId: string; candidateId: string; type: ActivityType; metadata?: Record<string, unknown>;
}) {
  const meta = ACTIVITY_META[input.type];
  const doc = await ActivityEvent.create({
    interviewId: input.interviewId,
    candidateId: input.candidateId,
    eventType: input.type,
    kind: meta.kind,
    severity: meta.severity,
    metadata: input.metadata ?? {},
  });
  return toActivityDTO(doc);
}

/** Records a browser-reported event plus any inferred follow-up events it triggers. */
export async function processClientEvent(input: {
  interviewId: string; candidateId: string; type: ClientActivityType; metadata?: unknown;
}) {
  const metadata = sanitizeMetadata(input.type, input.metadata);
  const events = [await recordActivity({ ...input, metadata })];

  if (input.type === "tab_hidden") {
    const n = await ActivityEvent.countDocuments({ interviewId: input.interviewId, eventType: "tab_hidden" });
    if (n >= TAB_SWITCH_STEP && n % TAB_SWITCH_STEP === 0) {
      events.push(await recordActivity({ ...input, type: "frequent_tab_switching", metadata: { count: n } }));
    }
  }
  if (input.type === "paste" && (metadata.length ?? 0) >= LARGE_PASTE_CHARS) {
    events.push(await recordActivity({ ...input, type: "large_paste", metadata }));
  }
  return events;
}

export interface ActivitySummary {
  counts: Record<string, number>;
  total: number;
  attentionScore: number;
  attentionLevel: "low" | "moderate" | "elevated";
  disclaimer: string;
}

export async function getActivitySummary(
  interviewId: string,
  weightOverrides?: Record<string, unknown>
): Promise<ActivitySummary> {
  const rows: { _id: ActivityType; n: number }[] = await ActivityEvent.aggregate([
    { $match: { interviewId: new Types.ObjectId(interviewId) } },
    { $group: { _id: "$eventType", n: { $sum: 1 } } },
  ]);
  const weights = effectiveWeights(weightOverrides);
  const counts: Record<string, number> = {};
  let score = 0;
  let total = 0;
  for (const r of rows) {
    counts[r._id] = r.n;
    total += r.n;
    score += (weights[r._id] ?? 0) * r.n;
  }
  const attentionLevel = score < 8 ? "low" : score < 20 ? "moderate" : "elevated";
  return {
    counts,
    total,
    attentionScore: score,
    attentionLevel,
    disclaimer:
      "Counts browser events only. It cannot see other devices or applications, and these events have innocent explanations. Review in context; this is not a finding of misconduct.",
  };
}

export async function listActivity(interviewId: string, limit = 500) {
  const rows = await ActivityEvent.find({ interviewId }).sort({ timestamp: 1 }).limit(limit);
  return rows.map(toActivityDTO);
}
