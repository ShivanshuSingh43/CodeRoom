import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";
import { resolveExecutableLanguage } from "./languages.service.js";
import type { LanguageKey } from "../types/index.js";

export const MAX_SOURCE_CHARS = 100_000;
export const MAX_STDIN_CHARS = 10_000;
const MAX_OUTPUT_CHARS = 10_000;
const CONCURRENCY = 3;
const REQUEST_TIMEOUT_CAP_MS = 10_000;

// Judge0 CE status IDs
const STATUS_IN_QUEUE = 1;
const STATUS_PROCESSING = 2;
const STATUS_ACCEPTED = 3;
const STATUS_COMPILATION_ERROR = 6;

export interface ExecOutcome {
  statusId: number;
  status: string;
  stdout: string;
  stderr: string;
  compileOutput: string;
  timeMs: number | null;
  memoryKb: number | null;
}

export interface CaseInput { label: string; isHidden: boolean; input: string; expected: string }

export interface CaseResult {
  label: string;
  isHidden: boolean;
  passed: boolean;
  status: string;
  timeMs: number | null;
  memoryKb: number | null;
  // Present only for non-hidden cases:
  input?: string;
  expected?: string;
  actual?: string;
  stderr?: string;
}

export interface RunSummary {
  passed: number;
  total: number;
  hiddenPassed: number;
  hiddenTotal: number;
  compileError: string | null;
  cases: CaseResult[];
}

export interface CustomRunResult extends ExecOutcome {
  mode: "custom";
}

export interface RunResult {
  examples: RunSummary | null;
  custom: CustomRunResult | null;
}

interface Judge0SubmissionResponse {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  status?: { id: number; description?: string };
  time?: string | null;
  memory?: number | null;
}

const enc = (s: string) => Buffer.from(s, "utf8").toString("base64");
const dec = (s?: string | null) => (s ? Buffer.from(s, "base64").toString("utf8") : "");
const clip = (s: string) => (s.length > MAX_OUTPUT_CHARS ? `${s.slice(0, MAX_OUTPUT_CHARS)}\n…[truncated]` : s);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const normalizeOutput = (s: string) =>
  s.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd()).join("\n").trim();

function validateSubmissionInput(p: { code: string; language: LanguageKey; stdin: string }) {
  if (!env.executionConfigured || !env.judge0Url) {
    throw new HttpError(503, "Code execution is not configured on this server (set JUDGE0_URL).", "EXECUTION_NOT_CONFIGURED");
  }
  if (typeof p.code !== "string") {
    throw new HttpError(400, "Source code must be a string", "INVALID_INPUT");
  }
  if (p.code.trim().length === 0) {
    throw new HttpError(400, "Source code cannot be empty", "EMPTY_SOURCE_CODE");
  }
  if (p.code.length > MAX_SOURCE_CHARS) {
    throw new HttpError(400, `Source code exceeds ${MAX_SOURCE_CHARS} characters`, "CODE_TOO_LARGE");
  }
  if (typeof p.stdin !== "string") {
    throw new HttpError(400, "Standard input must be a string", "INVALID_INPUT");
  }
  if (p.stdin.length > MAX_STDIN_CHARS) {
    throw new HttpError(400, `Standard input exceeds ${MAX_STDIN_CHARS} characters`, "INVALID_INPUT");
  }
  const { judge0Id, limits } = resolveExecutableLanguage(p.language);
  return { code: p.code, languageId: judge0Id, limits, stdin: p.stdin };
}

function buildJudge0Headers(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (env.JUDGE0_AUTH_TOKEN) {
    headers[env.JUDGE0_AUTH_HEADER] = env.JUDGE0_AUTH_TOKEN;
  }
  return headers;
}

async function fetchJudge0Json<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(100, timeoutMs));
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (res.status === 401 || res.status === 403) {
      throw new HttpError(502, "Judge0 authentication failed", "EXECUTION_AUTH_FAILED");
    }
    if (res.status === 400 || res.status === 422) {
      throw new HttpError(400, "Execution request rejected by Judge0", "INVALID_SUBMISSION");
    }
    if (res.status === 429) {
      throw new HttpError(503, "Execution service is temporarily busy. Please try again.", "EXECUTION_RATE_LIMITED");
    }
    if (!res.ok) {
      throw new HttpError(502, `Execution provider responded with status ${res.status}`, "EXECUTION_PROVIDER_ERROR");
    }
    try {
      return (await res.json()) as T;
    } catch {
      throw new HttpError(502, "Invalid response from execution provider", "EXECUTION_PROVIDER_ERROR");
    }
  } catch (err) {
    if (err instanceof HttpError) throw err;
    if ((err as Error).name === "AbortError") {
      throw new HttpError(504, "Execution provider timed out", "EXECUTION_TIMEOUT");
    }
    throw new HttpError(502, "Could not reach the execution provider", "EXECUTION_UNAVAILABLE");
  } finally {
    clearTimeout(timer);
  }
}

function toOutcome(j: Judge0SubmissionResponse): ExecOutcome {
  const stderrText = dec(j.stderr);
  const messageText = dec(j.message);
  const combinedStderr =
    stderrText && messageText && !stderrText.includes(messageText)
      ? `${stderrText}\n${messageText}`
      : stderrText || messageText;

  const parsedTime = j.time != null ? Number(j.time) : Number.NaN;
  const timeMs = !Number.isNaN(parsedTime) ? Math.round(parsedTime * 1000) : null;

  return {
    statusId: j.status?.id ?? 13,
    status: j.status?.description ?? "Internal Error",
    stdout: clip(dec(j.stdout)),
    stderr: clip(combinedStderr),
    compileOutput: clip(dec(j.compile_output)),
    timeMs,
    memoryKb: j.memory ?? null,
  };
}

export async function executeOnce(p: { code: string; language: LanguageKey; stdin: string }): Promise<ExecOutcome> {
  if (!env.executionConfigured || !env.judge0Url) {
    throw new HttpError(503, "Code execution is not configured on this server (set JUDGE0_URL).", "EXECUTION_NOT_CONFIGURED");
  }

  const { code, languageId, limits, stdin } = validateSubmissionInput(p);
  const base = env.judge0Url;
  const headers = buildJudge0Headers();
  const timeoutMs = env.JUDGE0_TIMEOUT_MS;
  const pollIntervalMs = env.JUDGE0_POLL_INTERVAL_MS;
  const deadline = Date.now() + timeoutMs;

  // Step 1: Create async submission and obtain token.
  const created = await fetchJudge0Json<{ token?: string }>(
    `${base}/submissions?base64_encoded=true&wait=false`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        source_code: enc(code),
        language_id: languageId,
        stdin: enc(stdin),
        cpu_time_limit: limits.cpuSeconds,
        wall_time_limit: limits.wallSeconds,
        memory_limit: limits.memoryKb,
      }),
    },
    Math.min(timeoutMs, REQUEST_TIMEOUT_CAP_MS)
  );

  if (!created?.token) {
    throw new HttpError(502, "Execution provider did not return a submission token", "EXECUTION_PROVIDER_ERROR");
  }

  // Step 2: Poll non-blockingly until Judge0 finishes processing or timeout expires.
  const pollUrl = `${base}/submissions/${encodeURIComponent(created.token)}?base64_encoded=true`;
  const maxAttempts = Math.max(1, Math.ceil(timeoutMs / pollIntervalMs) + 2);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new HttpError(504, "Execution provider timed out", "EXECUTION_TIMEOUT");
    }

    const result = await fetchJudge0Json<Judge0SubmissionResponse>(
      pollUrl,
      { method: "GET", headers },
      Math.min(remainingMs, REQUEST_TIMEOUT_CAP_MS)
    );

    const statusId = result.status?.id;
    if (statusId !== undefined && statusId !== STATUS_IN_QUEUE && statusId !== STATUS_PROCESSING) {
      return toOutcome(result);
    }

    if (Date.now() + pollIntervalMs >= deadline || attempt === maxAttempts) {
      throw new HttpError(504, "Execution provider timed out", "EXECUTION_TIMEOUT");
    }

    await sleep(pollIntervalMs);
  }

  throw new HttpError(504, "Execution provider timed out", "EXECUTION_TIMEOUT");
}

/** Free-form run with custom stdin (Judge0 status 3 = ran to completion). */
export async function runCustom(code: string, language: LanguageKey, stdin: string): Promise<CustomRunResult> {
  const r = await executeOnce({ code, language, stdin });
  return { mode: "custom" as const, ...r };
}

/** Runs example cases (if any) and, when stdin has non-whitespace text, one extra custom case. */
export async function runExamplesAndCustom(
  code: string,
  language: LanguageKey,
  examples: readonly { input?: string | null; output?: string | null }[],
  stdin: string
): Promise<RunResult> {
  const hasExamples = examples.length > 0;
  const hasCustom = stdin.trim().length > 0;
  if (!hasExamples && !hasCustom) {
    throw new HttpError(400, "Add example cases to the problem or type a custom input to run your code.", "NO_INPUT");
  }

  let examplesResult: RunSummary | null = null;
  let customResult: CustomRunResult | null = null;

  if (hasExamples) {
    examplesResult = await runCases(code, language, exampleCases(examples));
    if (hasCustom) {
      if (examplesResult.compileError !== null) {
        customResult = {
          mode: "custom",
          statusId: STATUS_COMPILATION_ERROR,
          status: "Compilation Error",
          stdout: "",
          stderr: "",
          compileOutput: examplesResult.compileError,
          timeMs: null,
          memoryKb: null,
        };
      } else {
        customResult = await runCustom(code, language, stdin);
      }
    }
  } else if (hasCustom) {
    customResult = await runCustom(code, language, stdin);
  }

  return { examples: examplesResult, custom: customResult };
}

function toCaseResult(c: CaseInput, r: ExecOutcome): CaseResult {
  const ranOk = r.statusId === STATUS_ACCEPTED;
  const matches = ranOk && normalizeOutput(r.stdout) === normalizeOutput(c.expected);
  const status = matches ? "Accepted" : ranOk ? "Wrong Answer" : r.status;
  const base: CaseResult = { label: c.label, isHidden: c.isHidden, passed: matches, status, timeMs: r.timeMs, memoryKb: r.memoryKb };
  // Hidden cases never reveal input, expected output or actual output.
  if (c.isHidden) return base;
  return { ...base, input: c.input, expected: c.expected, actual: r.stdout, stderr: r.stderr || undefined };
}

export async function runCases(code: string, language: LanguageKey, cases: CaseInput[]): Promise<RunSummary> {
  validateSubmissionInput({ code, language, stdin: "" });
  const results: CaseResult[] = [];
  let compileError: string | null = null;

  if (cases.length > 0) {
    // Run the first case alone: a compile error would be identical for every case.
    const first = await executeOnce({ code, language, stdin: cases[0]!.input });
    if (first.statusId === STATUS_COMPILATION_ERROR) {
      compileError = first.compileOutput || "Compilation failed";
      for (const c of cases) {
        results.push({
          label: c.label,
          isHidden: c.isHidden,
          passed: false,
          status: "Compilation Error",
          timeMs: null,
          memoryKb: null,
          ...(c.isHidden ? {} : { input: c.input, expected: c.expected }),
        });
      }
    } else {
      results.push(toCaseResult(cases[0]!, first));
      const rest = cases.slice(1);
      for (let i = 0; i < rest.length; i += CONCURRENCY) {
        const chunk = rest.slice(i, i + CONCURRENCY);
        const out = await Promise.all(chunk.map((c) => executeOnce({ code, language, stdin: c.input })));
        out.forEach((r, k) => results.push(toCaseResult(chunk[k]!, r)));
      }
    }
  }

  const hidden = results.filter((r) => r.isHidden);
  return {
    passed: results.filter((r) => r.passed).length,
    total: results.length,
    hiddenPassed: hidden.filter((r) => r.passed).length,
    hiddenTotal: hidden.length,
    compileError,
    cases: results,
  };
}

export const exampleCases = (examples: readonly { input?: string | null; output?: string | null }[]): CaseInput[] =>
  examples.map((e, i) => ({ label: `Example ${i + 1}`, isHidden: false, input: e.input ?? "", expected: e.output ?? "" }));

export const hiddenCases = (tests: readonly { input?: string | null; expectedOutput?: string | null }[]): CaseInput[] =>
  tests.map((t, i) => ({ label: `Hidden ${i + 1}`, isHidden: true, input: t.input ?? "", expected: t.expectedOutput ?? "" }));

const running = new Set<string>();

/** One execution at a time per interview: protects the provider and keeps results unambiguous. */
export async function withInterviewLock<T>(interviewId: string, fn: () => Promise<T>): Promise<T> {
  if (running.has(interviewId)) throw new HttpError(429, "Another execution is already running", "EXECUTION_BUSY");
  running.add(interviewId);
  try {
    return await fn();
  } finally {
    running.delete(interviewId);
  }
}
