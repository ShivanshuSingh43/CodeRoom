import { env } from "../config/env.js";
import {
  DEFAULT_EXECUTION_LIMITS,
  LANGUAGE_BY_KEY,
  LANGUAGE_CATALOG,
  type LanguageCatalogEntry,
  type LanguageKey,
} from "../config/languages.js";
import { HttpError } from "../utils/http.js";

export interface Judge0LanguageItem {
  id: number;
  name: string;
}

export interface MatchedJudge0Language {
  id: number;
  judge0Name: string;
}

export interface LanguageInfo {
  key: LanguageKey;
  label: string;
  monacoId: string;
  executable: boolean;
  judge0Name?: string;
  reason?: string;
}

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;
const DISCOVERY_TIMEOUT_MS = 10_000;

let discovered: Record<LanguageKey, MatchedJudge0Language | null> | null = null;
let refreshTimer: NodeJS.Timeout | undefined;

function parseVersion(name: string): number[] {
  const dotted = name.match(/\d+(?:\.\d+)+/);
  if (dotted) return dotted[0].split(".").map(Number);
  const single = name.match(/\d+/);
  return single ? [Number(single[0])] : [];
}

function compareVersions(a: number[], b: number[]): number {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Pure matcher: maps each catalog entry to the best Judge0 language entry
 * (highest preference regex -> highest numeric version -> highest id), or null if absent.
 */
export function matchJudge0Languages(
  catalog: readonly LanguageCatalogEntry[],
  judge0List: readonly Judge0LanguageItem[]
): Record<LanguageKey, MatchedJudge0Language | null> {
  const out: Record<LanguageKey, MatchedJudge0Language | null> = {};

  for (const entry of catalog) {
    let best: Judge0LanguageItem | null = null;

    for (const pattern of entry.judge0Match) {
      const candidates = judge0List.filter((item) => pattern.test(item.name));
      if (candidates.length === 0) continue;

      best = candidates.reduce((acc, cur) => {
        const cmp = compareVersions(parseVersion(cur.name), parseVersion(acc.name));
        if (cmp !== 0) return cmp > 0 ? cur : acc;
        return cur.id > acc.id ? cur : acc;
      });
      break;
    }

    out[entry.key] = best ? { id: best.id, judge0Name: best.name } : null;
  }

  return out;
}

function logDiscoverySummary(matches: Record<LanguageKey, MatchedJudge0Language | null>) {
  const available: string[] = [];
  const unavailable: string[] = [];
  for (const entry of LANGUAGE_CATALOG) {
    if (matches[entry.key]) available.push(entry.key);
    else unavailable.push(entry.key);
  }
  console.log(
    `[languages] ${available.length} of ${LANGUAGE_CATALOG.length} available: ${available.join(", ") || "none"}`
  );
  console.log(`[languages] unavailable on this Judge0: ${unavailable.join(", ") || "none"}`);
}

export async function refreshLanguages(): Promise<void> {
  if (!env.executionConfigured || !env.judge0Url) {
    discovered = null;
    console.log(`[languages] 0 of ${LANGUAGE_CATALOG.length} available: none (JUDGE0_URL not configured)`);
    console.log(`[languages] unavailable on this Judge0: ${LANGUAGE_CATALOG.map((l) => l.key).join(", ")}`);
    return;
  }

  const headers: Record<string, string> = {};
  if (env.JUDGE0_AUTH_TOKEN) {
    headers[env.JUDGE0_AUTH_HEADER] = env.JUDGE0_AUTH_TOKEN;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
  try {
    const res = await fetch(`${env.judge0Url}/languages`, { method: "GET", headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Judge0 /languages responded with status ${res.status}`);
    }
    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw)) {
      throw new Error("Judge0 /languages response is not an array");
    }
    const list: Judge0LanguageItem[] = raw.filter(
      (item): item is Judge0LanguageItem =>
        Boolean(item) && typeof (item as Judge0LanguageItem).id === "number" && typeof (item as Judge0LanguageItem).name === "string"
    );
    const matched = matchJudge0Languages(LANGUAGE_CATALOG, list);
    discovered = matched;
    logDiscoverySummary(matched);
  } catch (err) {
    const message = (err as Error).name === "AbortError" ? "request timed out" : (err as Error).message;
    console.warn(`[languages] refresh failed (${message}); ${discovered ? "keeping last good result" : "marking all unavailable"}`);
    if (!discovered) {
      console.log(`[languages] 0 of ${LANGUAGE_CATALOG.length} available: none`);
      console.log(`[languages] unavailable on this Judge0: ${LANGUAGE_CATALOG.map((l) => l.key).join(", ")}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function startLanguageRefresh(): Promise<void> {
  await refreshLanguages();
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => void refreshLanguages(), REFRESH_INTERVAL_MS);
  refreshTimer.unref();
}

export function stopLanguageRefresh(): void {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = undefined;
  }
}

/** Test helper to inject a discovery snapshot without network calls. */
export function setDiscoveredLanguages(matches: Record<LanguageKey, MatchedJudge0Language | null> | null): void {
  discovered = matches;
}

export function getLanguagesStatus(): { configured: boolean; languages: LanguageInfo[] } {
  const configured = env.executionConfigured;

  const languages: LanguageInfo[] = LANGUAGE_CATALOG.map((entry) => {
    if (!configured) {
      return {
        key: entry.key,
        label: entry.label,
        monacoId: entry.monacoId,
        executable: false,
      };
    }
    if (!discovered) {
      return {
        key: entry.key,
        label: entry.label,
        monacoId: entry.monacoId,
        executable: false,
        reason: "Judge0 unreachable",
      };
    }
    const match = discovered[entry.key];
    if (!match) {
      return {
        key: entry.key,
        label: entry.label,
        monacoId: entry.monacoId,
        executable: false,
        reason: "Not supported by this Judge0 instance",
      };
    }
    return {
      key: entry.key,
      label: entry.label,
      monacoId: entry.monacoId,
      executable: true,
      judge0Name: match.judge0Name,
    };
  });

  return { configured, languages };
}

export function getLanguageHealthSummary(): { total: number; executable: number } {
  const { configured, languages } = getLanguagesStatus();
  return {
    total: languages.length,
    executable: configured ? languages.filter((l) => l.executable).length : 0,
  };
}

export function resolveExecutableLanguage(key: LanguageKey): {
  entry: LanguageCatalogEntry;
  judge0Id: number;
  limits: Required<NonNullable<LanguageCatalogEntry["limits"]>>;
} {
  const entry = LANGUAGE_BY_KEY.get(key);
  const label = entry?.label ?? key;
  const match = entry && discovered ? discovered[entry.key] : null;

  if (!entry || !match) {
    throw new HttpError(400, `${label} is not available on this server's code runner.`, "LANGUAGE_UNAVAILABLE");
  }

  return {
    entry,
    judge0Id: match.id,
    limits: {
      cpuSeconds: entry.limits?.cpuSeconds ?? DEFAULT_EXECUTION_LIMITS.cpuSeconds,
      wallSeconds: entry.limits?.wallSeconds ?? DEFAULT_EXECUTION_LIMITS.wallSeconds,
      memoryKb: entry.limits?.memoryKb ?? DEFAULT_EXECUTION_LIMITS.memoryKb,
    },
  };
}
