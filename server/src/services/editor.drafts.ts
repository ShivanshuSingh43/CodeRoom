import type { LanguageKey } from "../types/index.js";

export type Drafts = Partial<Record<LanguageKey, string>>;

export interface LanguageBufferState {
  language: LanguageKey;
  code: string;
  drafts: Drafts;
}

/**
 * Switches the active language buffer: saves the current code under the old language
 * and restores the target language's saved draft (or its starter code if none exists).
 */
export function switchLanguageState(
  state: LanguageBufferState,
  next: LanguageKey,
  starterForNext: string
): LanguageBufferState {
  if (next === state.language) return state;

  const drafts: Drafts = { ...state.drafts, [state.language]: state.code };
  const code = drafts[next] ?? starterForNext;
  delete drafts[next];

  return { language: next, code, drafts };
}

/**
 * Drops drafts that are empty/whitespace-only or still identical to the old problem's starter.
 */
export function pruneUntouchedDrafts(
  drafts: Drafts,
  oldStarters: Partial<Record<LanguageKey, string>>
): Drafts {
  const next: Drafts = {};
  for (const [lang, text] of Object.entries(drafts) as [LanguageKey, string | undefined][]) {
    if (typeof text !== "string") continue;
    if (text.trim() === "") continue;
    if (text === oldStarters[lang]) continue;
    next[lang] = text;
  }
  return next;
}
