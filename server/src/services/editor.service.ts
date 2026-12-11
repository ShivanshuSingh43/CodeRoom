import { InterviewSession, Problem } from "../models/index.js";
import type { LanguageKey } from "../types/index.js";
import { pruneUntouchedDrafts, switchLanguageState, type Drafts } from "./editor.drafts.js";

/**
 * Live editor state. The authoritative copy lives in memory while an interview is active
 * and is flushed to MongoDB on a short debounce, on end, and on shutdown.
 *
 * Sync strategy: whole-document updates with a monotonically increasing revision
 * (last-writer-wins). The Doc shape is deliberately small so a Yjs document can replace it later.
 */
interface Doc {
  interviewId: string;
  code: string;
  language: LanguageKey;
  drafts: Drafts;
  revision: number;
  lastAuthorId: string | null;
  dirty: boolean;
  timer?: NodeJS.Timeout;
}

const docs = new Map<string, Doc>();
const FLUSH_MS = 1500;

export async function starterFor(problemId: unknown, language: LanguageKey): Promise<string> {
  if (!problemId) return "";
  const p = await Problem.findById(problemId).select("starterCode");
  return p?.starterCode?.get(language) ?? "";
}

export async function ensureSession(interview: {
  _id: unknown; language: LanguageKey; currentProblemId?: unknown;
}) {
  const starter = await starterFor(interview.currentProblemId, interview.language);
  try {
    return await InterviewSession.findOneAndUpdate(
      { interviewId: interview._id },
      { $setOnInsert: { interviewId: interview._id, language: interview.language, currentCode: starter } },
      { upsert: true, new: true }
    );
  } catch (err) {
    // Two participants joining at the same instant can race on the unique index.
    if ((err as { code?: number }).code === 11000) return InterviewSession.findOne({ interviewId: interview._id });
    throw err;
  }
}

export async function getDoc(interviewId: string): Promise<Doc> {
  const cached = docs.get(interviewId);
  if (cached) return cached;
  const session = await InterviewSession.findOne({ interviewId });
  if (!session) throw new Error("Session not initialised");
  const doc: Doc = {
    interviewId,
    code: session.currentCode,
    language: session.language as LanguageKey,
    drafts: session.drafts && typeof session.drafts === "object" ? { ...(session.drafts as Drafts) } : {},
    revision: session.revision,
    lastAuthorId: session.lastEditedBy ? String(session.lastEditedBy) : null,
    dirty: false,
  };
  // Another caller may have populated the cache while we awaited.
  return docs.get(interviewId) ?? (docs.set(interviewId, doc), doc);
}

export function snapshot(doc: Doc) {
  return { code: doc.code, language: doc.language, revision: doc.revision, authorId: doc.lastAuthorId };
}

export async function applyUpdate(
  interviewId: string,
  authorId: string | null,
  update: { code?: string }
) {
  const doc = await getDoc(interviewId);
  if (update.code !== undefined) doc.code = update.code;
  doc.revision += 1;
  doc.lastAuthorId = authorId;
  doc.dirty = true;
  schedule(doc);
  return doc;
}

export async function switchLanguage(
  interviewId: string,
  authorId: string | null,
  language: LanguageKey,
  problemId: unknown
) {
  const [doc, starter] = await Promise.all([getDoc(interviewId), starterFor(problemId, language)]);
  const next = switchLanguageState({ language: doc.language, code: doc.code, drafts: doc.drafts }, language, starter);
  if (next.language === doc.language) return doc;
  doc.language = next.language;
  doc.code = next.code;
  doc.drafts = next.drafts;
  doc.revision += 1;
  doc.lastAuthorId = authorId;
  doc.dirty = true;
  schedule(doc);
  return doc;
}

function schedule(doc: Doc) {
  if (doc.timer) return;
  doc.timer = setTimeout(() => void flush(doc.interviewId), FLUSH_MS);
}

export async function flush(interviewId: string): Promise<void> {
  const doc = docs.get(interviewId);
  if (!doc) return;
  if (doc.timer) { clearTimeout(doc.timer); doc.timer = undefined; }
  if (!doc.dirty) return;
  const { code, language, drafts, revision, lastAuthorId } = doc;
  try {
    await InterviewSession.updateOne(
      { interviewId },
      { $set: { currentCode: code, language, drafts: { ...drafts }, revision, lastEditedBy: lastAuthorId } }
    );
    // Only clear the flag if nothing changed while the write was in flight.
    if (doc.revision === revision) doc.dirty = false;
    else schedule(doc);
  } catch (err) {
    console.error("[editor] flush failed, will retry:", (err as Error).message);
    schedule(doc);
  }
}

export async function release(interviewId: string): Promise<void> {
  await flush(interviewId);
  const doc = docs.get(interviewId);
  if (doc && !doc.dirty) docs.delete(interviewId);
}

export async function flushAll(): Promise<void> {
  await Promise.all([...docs.keys()].map((id) => flush(id)));
}

/**
 * When the interviewer switches problems, swap the starter template only if the candidate
 * has not started writing (empty, or still exactly an old starter). Otherwise keep their work.
 */
export async function resetToStarterIfPristine(
  interviewId: string,
  oldProblemId: unknown,
  newProblemId: unknown
): Promise<boolean> {
  const doc = await getDoc(interviewId);
  const old = oldProblemId ? await Problem.findById(oldProblemId).select("starterCode") : null;
  const oldStarterMap: Partial<Record<LanguageKey, string>> =
    old?.starterCode instanceof Map
      ? Object.fromEntries(old.starterCode)
      : ((old?.starterCode as Partial<Record<LanguageKey, string>> | undefined) ?? {});

  const pruned = pruneUntouchedDrafts(doc.drafts, oldStarterMap);
  if (Object.keys(pruned).length !== Object.keys(doc.drafts).length) {
    doc.drafts = pruned;
    doc.dirty = true;
    schedule(doc);
  }

  const oldStarters = Object.values(oldStarterMap);
  const pristine = doc.code.trim() === "" || oldStarters.includes(doc.code);
  if (!pristine) return false;
  const next = await starterFor(newProblemId, doc.language);
  await applyUpdate(interviewId, null, { code: next });
  return true;
}
