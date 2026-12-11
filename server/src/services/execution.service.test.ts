import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

// env.ts validates process.env at import time, so set it before importing the service.
process.env.MONGODB_URI = "mongodb://localhost/test";
process.env.JWT_SECRET = "x".repeat(40);
process.env.JUDGE0_URL = "http://judge0.test";
process.env.JUDGE0_AUTH_HEADER = "X-Auth-Token";
process.env.JUDGE0_AUTH_TOKEN = "test-secret-token";
process.env.JUDGE0_POLL_INTERVAL_MS = "10";
process.env.JUDGE0_TIMEOUT_MS = "120";

type Ex = typeof import("./execution.service.js");
type LangSvc = typeof import("./languages.service.js");
let ex: Ex;
let langSvc: LangSvc;
let prob: (typeof import("../seed/problems.data.js"))["seedProblems"][number];
const answers = new Map<string, string>();
let createCalls = 0;
let pollCalls = 0;
let lastLanguageId: number | null = null;
let lastLimits: { cpu_time_limit?: number; wall_time_limit?: number; memory_limit?: number } | null = null;
let lastAuthHeader: string | null = null;
let mode: "ok" | "provider500" | "auth401" | "networkError" | "stuckProcessing" = "ok";

interface FakeSubmission {
  src: string;
  stdin: string;
  languageId: number;
  polls: number;
}
const submissions = new Map<string, FakeSubmission>();
let seq = 1;

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const unb64 = (s: string) => Buffer.from(s, "base64").toString("utf8");

before(async () => {
  const data = await import("../seed/problems.data.js");
  ex = await import("./execution.service.js");
  langSvc = await import("./languages.service.js");
  const { LANGUAGE_CATALOG } = await import("../config/languages.js");
  langSvc.setDiscoveredLanguages(
    langSvc.matchJudge0Languages(LANGUAGE_CATALOG, [
      { id: 71, name: "Python (3.8.1)" },
      { id: 63, name: "JavaScript (Node.js 12.14.0)" },
      { id: 62, name: "Java (OpenJDK 13.0.1)" },
      { id: 54, name: "C++ (GCC 9.2.0)" },
    ])
  );
  prob = data.seedProblems.find((p) => p.slug === "two-sum")!;
  for (const e of prob.examples) answers.set(e.input, e.output);
  for (const t of prob.hiddenTestCases) answers.set(t.input, t.expectedOutput);

  // Fake async Judge0 CE server: POST creates a token, GET polls In Queue -> Processing -> Final.
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    const headers = (init?.headers ?? {}) as Record<string, string>;
    lastAuthHeader = headers["X-Auth-Token"] ?? null;

    if (mode === "networkError") throw new TypeError("fetch failed");
    if (mode === "auth401") return { ok: false, status: 401, json: async () => ({ error: "unauthorized" }) };
    if (mode === "provider500") return { ok: false, status: 500, json: async () => ({}) };

    if (method === "POST" && url.includes("/submissions?base64_encoded=true&wait=false")) {
      createCalls++;
      const body = JSON.parse(String(init?.body ?? "{}"));
      lastLanguageId = body.language_id;
      lastLimits = {
        cpu_time_limit: body.cpu_time_limit,
        wall_time_limit: body.wall_time_limit,
        memory_limit: body.memory_limit,
      };
      const token = `tok-${seq++}`;
      submissions.set(token, {
        src: unb64(body.source_code),
        stdin: unb64(body.stdin ?? ""),
        languageId: body.language_id,
        polls: 0,
      });
      return { ok: true, status: 201, json: async () => ({ token }) };
    }

    if (method === "GET" && url.includes("/submissions/")) {
      pollCalls++;
      const tokenMatch = url.match(/\/submissions\/([^?]+)/);
      const token = tokenMatch ? decodeURIComponent(tokenMatch[1]!) : "";
      const sub = submissions.get(token);
      if (!sub) return { ok: false, status: 404, json: async () => ({}) };
      sub.polls++;

      if (mode === "stuckProcessing") {
        return { ok: true, status: 200, json: async () => ({ status: { id: 2, description: "Processing" } }) };
      }

      if (sub.polls === 1) {
        return { ok: true, status: 200, json: async () => ({ status: { id: 1, description: "In Queue" } }) };
      }
      if (sub.polls === 2) {
        return { ok: true, status: 200, json: async () => ({ status: { id: 2, description: "Processing" } }) };
      }

      const reply = (status: { id: number; description: string }, extra: object = {}) => ({
        ok: true,
        status: 200,
        json: async () => ({ status, time: "0.012", memory: 3000, ...extra }),
      });

      if (sub.src.includes("COMPILE_ERROR")) {
        return reply({ id: 6, description: "Compilation Error" }, { compile_output: b64("error: boom") });
      }
      if (sub.src.includes("RUNTIME")) {
        return reply({ id: 11, description: "Runtime Error (NZEC)" }, { stderr: b64("Traceback") });
      }
      if (sub.src.includes("TLE")) {
        return reply({ id: 5, description: "Time Limit Exceeded" }, { message: b64("Time limit exceeded") });
      }
      if (sub.src.includes("WRONG")) {
        return reply({ id: 3, description: "Accepted" }, { stdout: b64("9 9\n") });
      }
      if (sub.src.includes("Hello CodeRoom")) {
        const echo = sub.stdin ? `Hello CodeRoom ${sub.stdin.trim()}\n` : "Hello CodeRoom\n";
        return reply({ id: 3, description: "Accepted" }, { stdout: b64(echo) });
      }
      return reply({ id: 3, description: "Accepted" }, { stdout: b64(`${answers.get(sub.stdin)}  \n\n`) });
    }

    return { ok: false, status: 404, json: async () => ({}) };
  }) as unknown as typeof fetch;
});

const allCases = () => [...ex.exampleCases(prob.examples), ...ex.hiddenCases(prob.hiddenTestCases)];

describe("execution service", () => {
  it("maps all 4 languages to exact Judge0 CE language IDs, sends auth header, and applies per-language limits", async () => {
    const cases: Array<{ lang: string; expectedId: number; expectedMemoryKb: number; expectedWallSec: number; code: string }> = [
      { lang: "python", expectedId: 71, expectedMemoryKb: 256_000, expectedWallSec: 10, code: 'print("Hello CodeRoom")' },
      { lang: "javascript", expectedId: 63, expectedMemoryKb: 256_000, expectedWallSec: 10, code: 'console.log("Hello CodeRoom");' },
      { lang: "java", expectedId: 62, expectedMemoryKb: 512_000, expectedWallSec: 15, code: 'public class Main { public static void main(String[] args) { System.out.println("Hello CodeRoom"); } }' },
      { lang: "cpp", expectedId: 54, expectedMemoryKb: 256_000, expectedWallSec: 10, code: '#include <iostream>\nint main(){ std::cout << "Hello CodeRoom"; return 0; }' },
    ];

    for (const item of cases) {
      pollCalls = 0;
      const out = await ex.runCustom(item.code, item.lang, "");
      assert.equal(lastLanguageId, item.expectedId);
      assert.equal(lastLimits?.memory_limit, item.expectedMemoryKb);
      assert.equal(lastLimits?.wall_time_limit, item.expectedWallSec);
      assert.equal(lastAuthHeader, "test-secret-token");
      assert.equal(out.statusId, 3);
      assert.equal(out.stdout, "Hello CodeRoom\n");
      assert.equal(pollCalls, 3); // In Queue -> Processing -> Accepted
    }
  });

  it("passes custom stdin and returns time and memory", async () => {
    const c = await ex.runCustom('print("Hello CodeRoom")', "python", "from-stdin\n");
    assert.equal(c.statusId, 3);
    assert.equal(c.stdout, "Hello CodeRoom from-stdin\n");
    assert.equal(c.timeMs, 12);
    assert.equal(c.memoryKb, 3000);
  });

  it("passes a correct solution, ignores trailing whitespace, and redacts hidden cases", async () => {
    const r = await ex.runCases("ok", "python", allCases());
    assert.equal(r.passed, r.total);
    assert.equal(r.hiddenTotal, prob.hiddenTestCases.length);
    for (const c of r.cases.filter((c) => c.isHidden)) {
      for (const k of ["input", "expected", "actual", "stderr"] as const) {
        assert.equal(c[k], undefined, `hidden case leaked ${k}`);
      }
    }
  });

  it("detects wrong answers", async () => {
    const r = await ex.runCases("WRONG", "python", allCases());
    assert.equal(r.passed, 0);
    assert.equal(r.cases[0]!.status, "Wrong Answer");
  });

  it("short-circuits on a compile error with a single submission", async () => {
    createCalls = 0;
    const r = await ex.runCases("COMPILE_ERROR", "cpp", allCases());
    assert.equal(createCalls, 1);
    assert.equal(r.compileError, "error: boom");
    assert.ok(r.cases.every((c) => c.status === "Compilation Error"));
  });

  it("reports runtime errors and time limit exceeded", async () => {
    const rt = await ex.runCases("RUNTIME", "java", allCases());
    assert.match(rt.cases[0]!.status, /Runtime Error/);

    const tle = await ex.runCustom("TLE", "python", "");
    assert.equal(tle.statusId, 5);
    assert.equal(tle.status, "Time Limit Exceeded");
    assert.match(tle.stderr, /Time limit exceeded/);
  });

  it("rejects empty source code, unavailable/unknown language, and oversized stdin without calling Judge0", async () => {
    createCalls = 0;
    await assert.rejects(
      ex.executeOnce({ code: "   \n  ", language: "python", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 400 && e.code === "EMPTY_SOURCE_CODE"
    );
    await assert.rejects(
      ex.executeOnce({ code: "print(1)", language: "erlang", stdin: "" }),
      (e: { status: number; code: string; message: string }) =>
        e.status === 400 &&
        e.code === "LANGUAGE_UNAVAILABLE" &&
        e.message === "Erlang is not available on this server's code runner."
    );
    await assert.rejects(
      ex.executeOnce({ code: "print(1)", language: "unknown-lang", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 400 && e.code === "LANGUAGE_UNAVAILABLE"
    );
    await assert.rejects(
      ex.executeOnce({ code: "print(1)", language: "python", stdin: "a".repeat(ex.MAX_STDIN_CHARS + 1) }),
      (e: { status: number; code: string }) => e.status === 400 && e.code === "INVALID_INPUT"
    );
    assert.equal(createCalls, 0);
  });

  it("maps Judge0 auth failure (401), server error (500), network error, and timeout cleanly", async () => {
    mode = "auth401";
    await assert.rejects(
      ex.executeOnce({ code: "x", language: "python", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 502 && e.code === "EXECUTION_AUTH_FAILED"
    );

    mode = "provider500";
    await assert.rejects(
      ex.executeOnce({ code: "x", language: "python", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 502 && e.code === "EXECUTION_PROVIDER_ERROR"
    );

    mode = "networkError";
    await assert.rejects(
      ex.executeOnce({ code: "x", language: "python", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 502 && e.code === "EXECUTION_UNAVAILABLE"
    );

    mode = "stuckProcessing";
    await assert.rejects(
      ex.executeOnce({ code: "x", language: "python", stdin: "" }),
      (e: { status: number; code: string }) => e.status === 504 && e.code === "EXECUTION_TIMEOUT"
    );

    mode = "ok";
  });

  it("allows one execution at a time per interview and releases the lock", async () => {
    const first = ex.withInterviewLock("i1", () => new Promise((r) => setTimeout(r, 30)));
    await assert.rejects(ex.withInterviewLock("i1", async () => 1), (e: { code: string }) => e.code === "EXECUTION_BUSY");
    await first;
    assert.equal(await ex.withInterviewLock("i1", async () => 1), 1);
  });

  it("normalises output", () => {
    assert.equal(ex.normalizeOutput("a \r\nb  \n\n"), "a\nb");
  });

  describe("runExamplesAndCustom", () => {
    it("runs examples only when stdin is empty or whitespace-only", async () => {
      for (const blank of ["", "   \n\t  "]) {
        const r = await ex.runExamplesAndCustom("ok", "python", prob.examples, blank);
        assert.ok(r.examples);
        assert.equal(r.examples.passed, prob.examples.length);
        assert.equal(r.examples.total, prob.examples.length);
        assert.equal(r.custom, null);
      }
    });

    it("runs examples and custom when stdin has text, with no pass/fail on custom", async () => {
      const r = await ex.runExamplesAndCustom("ok", "python", prob.examples, prob.examples[0]!.input);
      assert.ok(r.examples);
      assert.equal(r.examples.passed, prob.examples.length);
      assert.ok(r.custom);
      assert.equal(r.custom.statusId, 3);
      assert.equal(r.custom.status, "Accepted");
      assert.equal(r.custom.timeMs, 12);
      assert.equal(r.custom.memoryKb, 3000);
      assert.equal("passed" in r.custom, false);
    });

    it("runs custom only when examples is empty and stdin has text", async () => {
      const r = await ex.runExamplesAndCustom('print("Hello CodeRoom")', "python", [], "custom-arg\n");
      assert.equal(r.examples, null);
      assert.ok(r.custom);
      assert.equal(r.custom.statusId, 3);
      assert.equal(r.custom.stdout, "Hello CodeRoom custom-arg\n");
    });

    it("throws NO_INPUT when examples is empty and stdin is empty", async () => {
      await assert.rejects(
        ex.runExamplesAndCustom("ok", "python", [], ""),
        (e: { status: number; code: string; message: string }) =>
          e.status === 400 &&
          e.code === "NO_INPUT" &&
          e.message === "Add example cases to the problem or type a custom input to run your code."
      );
    });

    it("makes one provider call on compile error and reuses compile output for custom", async () => {
      createCalls = 0;
      const r = await ex.runExamplesAndCustom("COMPILE_ERROR", "cpp", prob.examples, "1 2\n");
      assert.equal(createCalls, 1);
      assert.ok(r.examples);
      assert.equal(r.examples.compileError, "error: boom");
      assert.ok(r.custom);
      assert.equal(r.custom.statusId, 6);
      assert.equal(r.custom.status, "Compilation Error");
      assert.equal(r.custom.compileOutput, "error: boom");
    });

    it("maps provider failure to typed 502", async () => {
      mode = "provider500";
      await assert.rejects(
        ex.runExamplesAndCustom("ok", "python", prob.examples, "1 2\n"),
        (e: { status: number; code: string }) => e.status === 502 && e.code === "EXECUTION_PROVIDER_ERROR"
      );
      mode = "ok";
    });
  });
});
