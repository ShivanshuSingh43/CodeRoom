import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LANGUAGE_CATALOG } from "../config/languages.js";
import { matchJudge0Languages, type Judge0LanguageItem } from "./languages.service.js";

// Representative Judge0 CE /languages fixture (note: patterns are unverified against a live Judge0 server).
const FIXTURE: Judge0LanguageItem[] = [
  { id: 48, name: "C (GCC 7.4.0)" },
  { id: 49, name: "C (GCC 8.3.0)" },
  { id: 50, name: "C (GCC 9.2.0)" },
  { id: 75, name: "C (Clang 7.0.1)" },
  { id: 52, name: "C++ (GCC 7.4.0)" },
  { id: 53, name: "C++ (GCC 8.3.0)" },
  { id: 54, name: "C++ (GCC 9.2.0)" },
  { id: 105, name: "C++ (GCC 10.2.0)" },
  { id: 76, name: "C++ (Clang 14.0.0)" },
  { id: 51, name: "C# (Mono 6.6.0.161)" },
  { id: 62, name: "Java (OpenJDK 13.0.1)" },
  { id: 91, name: "Java (JDK 17.0.6)" },
  { id: 70, name: "Python (2.7.17)" },
  { id: 71, name: "Python (3.8.1)" },
  { id: 100, name: "Python (3.11.2)" },
  { id: 63, name: "JavaScript (Node.js 12.14.0)" },
  { id: 74, name: "TypeScript (3.7.4)" },
  { id: 60, name: "Go (1.13.5)" },
  { id: 78, name: "Kotlin (1.3.70)" },
  { id: 83, name: "Swift (5.2.3)" },
  { id: 73, name: "Rust (1.40.0)" },
  { id: 72, name: "Ruby (2.7.0)" },
  { id: 68, name: "PHP (7.4.1)" },
  { id: 81, name: "Scala (2.13.2)" },
  { id: 57, name: "Elixir (1.9.4)" },
  // Intentionally omit Erlang and Racket to verify unavailable entries return null.
  { id: 90, name: "Dart (2.19.2)" },
];

describe("languages service", () => {
  it("picks the highest version numerically when several exist", () => {
    const res = matchJudge0Languages(LANGUAGE_CATALOG, FIXTURE);
    assert.deepEqual(res.python, { id: 100, judge0Name: "Python (3.11.2)" });
    assert.deepEqual(res.java, { id: 91, judge0Name: "Java (JDK 17.0.6)" });
    assert.deepEqual(res.c, { id: 50, judge0Name: "C (GCC 9.2.0)" });
  });

  it("prefers GCC over Clang for C and C++ even if Clang has a higher version", () => {
    const res = matchJudge0Languages(LANGUAGE_CATALOG, FIXTURE);
    assert.deepEqual(res.cpp, { id: 105, judge0Name: "C++ (GCC 10.2.0)" });
    assert.deepEqual(res.c, { id: 50, judge0Name: "C (GCC 9.2.0)" });

    // Falls back to Clang when GCC is absent.
    const clangOnly = FIXTURE.filter((x) => !x.name.includes("GCC"));
    const fallback = matchJudge0Languages(LANGUAGE_CATALOG, clangOnly);
    assert.deepEqual(fallback.cpp, { id: 76, judge0Name: "C++ (Clang 14.0.0)" });
    assert.deepEqual(fallback.c, { id: 75, judge0Name: "C (Clang 7.0.1)" });
  });

  it("ignores Python 2.7 and matches only Python 3", () => {
    const py2Only = [{ id: 70, name: "Python (2.7.17)" }];
    const res = matchJudge0Languages(LANGUAGE_CATALOG, py2Only);
    assert.equal(res.python, null);

    const both = [{ id: 70, name: "Python (2.7.17)" }, { id: 71, name: "Python (3.8.1)" }];
    const res2 = matchJudge0Languages(LANGUAGE_CATALOG, both);
    assert.deepEqual(res2.python, { id: 71, judge0Name: "Python (3.8.1)" });
  });

  it("returns null for languages absent from Judge0", () => {
    const res = matchJudge0Languages(LANGUAGE_CATALOG, FIXTURE);
    assert.equal(res.erlang, null);
    assert.equal(res.racket, null);
  });

  it("is deterministic regardless of input order and breaks equal-version ties by highest id", () => {
    const forward = matchJudge0Languages(LANGUAGE_CATALOG, FIXTURE);
    const reversed = matchJudge0Languages(LANGUAGE_CATALOG, [...FIXTURE].reverse());
    assert.deepEqual(forward, reversed);

    const tie = matchJudge0Languages(LANGUAGE_CATALOG, [
      { id: 10, name: "Ruby (2.7.0)" },
      { id: 72, name: "Ruby (2.7.0)" },
    ]);
    assert.deepEqual(tie.ruby, { id: 72, judge0Name: "Ruby (2.7.0)" });
  });

  it("maps ids correctly across the fixture", () => {
    const res = matchJudge0Languages(LANGUAGE_CATALOG, FIXTURE);
    assert.equal(res.javascript?.id, 63);
    assert.equal(res.typescript?.id, 74);
    assert.equal(res.csharp?.id, 51);
    assert.equal(res.go?.id, 60);
    assert.equal(res.kotlin?.id, 78);
    assert.equal(res.swift?.id, 83);
    assert.equal(res.rust?.id, 73);
    assert.equal(res.ruby?.id, 72);
    assert.equal(res.php?.id, 68);
    assert.equal(res.scala?.id, 81);
    assert.equal(res.elixir?.id, 57);
    assert.equal(res.dart?.id, 90);
  });

  it("provides a non-empty starter template with TODO comment for every catalog entry", () => {
    assert.equal(LANGUAGE_CATALOG.length, 18);
    for (const entry of LANGUAGE_CATALOG) {
      assert.ok(entry.starter.trim().length > 0, `${entry.key} has empty starter`);
      assert.match(entry.starter, /TODO:\s*implement/, `${entry.key} starter missing TODO comment`);
    }
    const java = LANGUAGE_CATALOG.find((l) => l.key === "java");
    assert.match(java!.starter, /public class Main/);
  });
});
