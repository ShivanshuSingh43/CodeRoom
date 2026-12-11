import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pruneUntouchedDrafts, switchLanguageState, type Drafts } from "./editor.drafts.js";

describe("editor drafts", () => {
  it("first switch to a new language gives that language's starter and saves the old code", () => {
    const initial = { language: "python" as const, code: "print('hi')", drafts: {} };
    const next = switchLanguageState(initial, "java", "public class Main {}");

    assert.equal(next.language, "java");
    assert.equal(next.code, "public class Main {}");
    assert.deepEqual(next.drafts, { python: "print('hi')" });
  });

  it("switching back restores the old code exactly", () => {
    const s1 = { language: "python" as const, code: "def solve():\n    return 42\n", drafts: {} };
    const s2 = switchLanguageState(s1, "cpp", "int main() {}");
    const s3 = switchLanguageState(s2, "python", "# starter");

    assert.equal(s3.language, "python");
    assert.equal(s3.code, "def solve():\n    return 42\n");
    assert.deepEqual(s3.drafts, { cpp: "int main() {}" });
  });

  it("same-language switch is a no-op", () => {
    const state = { language: "javascript" as const, code: "console.log(1);", drafts: { python: "pass" } };
    const next = switchLanguageState(state, "javascript", "// ignored starter");
    assert.equal(next, state);
  });

  it("a language with no starter gives an empty string", () => {
    const state = { language: "python" as const, code: "x = 1", drafts: {} };
    const next = switchLanguageState(state, "cpp", "");

    assert.equal(next.language, "cpp");
    assert.equal(next.code, "");
    assert.deepEqual(next.drafts, { python: "x = 1" });
  });

  it("repeated A -> B -> A -> B round trips never lose or duplicate text", () => {
    const starters = { python: "# py starter", java: "// java starter" };
    let state = { language: "python" as const, code: "print('v1')", drafts: {} as Drafts };

    state = switchLanguageState(state, "java", starters.java);
    assert.equal(state.code, starters.java);
    state = { ...state, code: "class Main { /* v1 */ }" };

    state = switchLanguageState(state, "python", starters.python);
    assert.equal(state.code, "print('v1')");
    state = { ...state, code: "print('v2')" };

    state = switchLanguageState(state, "java", starters.java);
    assert.equal(state.code, "class Main { /* v1 */ }");

    state = switchLanguageState(state, "python", starters.python);
    assert.equal(state.code, "print('v2')");
    assert.deepEqual(state.drafts, { java: "class Main { /* v1 */ }" });
  });

  it("pruneUntouchedDrafts removes empty and untouched drafts but keeps edited ones", () => {
    const oldStarters = {
      python: "# py starter",
      javascript: "// js starter",
      java: "// java starter",
    };
    const drafts: Drafts = {
      python: "# py starter",
      javascript: "   \n\t ",
      java: "// java starter\nSystem.out.println(1);",
      cpp: "int main() { return 0; }",
    };

    const pruned = pruneUntouchedDrafts(drafts, oldStarters);
    assert.deepEqual(pruned, {
      java: "// java starter\nSystem.out.println(1);",
      cpp: "int main() { return 0; }",
    });
  });
});
