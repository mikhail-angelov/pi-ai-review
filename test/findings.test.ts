import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFinding, normalizeAndFilterFindings, flattenReviewerFindings } from "../src/core/findings.js";

test("filter low severity and low confidence", () => {
  const findings = normalizeAndFilterFindings([
    {
      severity: "low",
      category: "correctness",
      file: "src/a.ts",
      title: "Weak issue",
      problem: "Maybe wrong",
      confidence: "high"
    },
    {
      severity: "high",
      category: "security",
      file: "src/auth.ts",
      title: "Missing ownership check",
      problem: "Route does not check ownership",
      confidence: "medium"
    },
    {
      severity: "critical",
      category: "security",
      file: "src/auth.ts",
      title: "Low confidence thing",
      problem: "Not enough context",
      confidence: "low"
    }
  ]);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].title, "Missing ownership check");
});

test("dedupe similar findings and merge reviewers", () => {
  const findings = normalizeAndFilterFindings([
    {
      severity: "high",
      category: "security",
      file: "src/auth.ts",
      lineStart: 42,
      title: "Missing ownership check",
      problem: "No user ownership check",
      confidence: "medium",
      reviewers: ["security"]
    },
    {
      severity: "medium",
      category: "security",
      file: "src/auth.ts",
      lineStart: 44,
      title: "Missing ownership check",
      problem: "Route lacks ownership validation",
      confidence: "high",
      reviewers: ["backend"]
    }
  ]);

  assert.equal(findings.length, 1);
  assert.deepEqual(findings[0].reviewers.sort(), ["backend", "security"]);
});

test("flattenReviewerFindings combines findings from multiple reviewer results", () => {
  const results = [
    {
      reviewer: "correctness",
      summary: "Found bugs",
      findings: [
        { severity: "high", category: "correctness", file: "src/a.ts", title: "Null ref", problem: "Possible null" },
        { severity: "medium", category: "correctness", file: "src/b.ts", title: "Race", problem: "Race condition" }
      ],
      raw: "{}"
    },
    {
      reviewer: "security",
      summary: "Found issues",
      findings: [
        { severity: "critical", category: "security", file: "src/auth.ts", title: "No auth", problem: "Missing check" }
      ],
      raw: "{}"
    }
  ];

  const flattened = flattenReviewerFindings(results);
  assert.equal(flattened.length, 3);
});

test("flattenReviewerFindings tags each finding with the source reviewer id", () => {
  const results = [
    {
      reviewer: "correctness",
      summary: "Found bugs",
      findings: [
        { severity: "high", category: "correctness", file: "src/a.ts", title: "Null ref", problem: "Possible null" }
      ],
      raw: "{}"
    }
  ];

  const flattened = flattenReviewerFindings(results);
  assert.equal(flattened.length, 1);
  assert.deepEqual(flattened[0].reviewers, ["correctness"]);
});

test("flattenReviewerFindings preserves existing reviewers and merges with source", () => {
  const results = [
    {
      reviewer: "backend",
      summary: "Found issues",
      findings: [
        { severity: "high", category: "backend", file: "src/api.ts", title: "Bug", problem: "A bug", reviewers: ["security"] }
      ],
      raw: "{}"
    }
  ];

  const flattened = flattenReviewerFindings(results);
  assert.equal(flattened.length, 1);
  assert.deepEqual(flattened[0].reviewers.sort(), ["backend", "security"]);
});

test("flattenReviewerFindings with empty findings arrays returns empty array", () => {
  const results = [
    { reviewer: "correctness", summary: "OK", findings: [], raw: "{}" },
    { reviewer: "security", summary: "OK", findings: [], raw: "{}" }
  ];

  const flattened = flattenReviewerFindings(results);
  assert.equal(flattened.length, 0);
});

test("flattenReviewerFindings with undefined findings does not throw", () => {
  const results = [
    { reviewer: "correctness", summary: "OK", findings: undefined, raw: "{}" },
    { reviewer: "security", summary: "OK", raw: "{}" }
  ];

  const flattened = flattenReviewerFindings(results);
  assert.equal(flattened.length, 0);
});

test("normalizeFinding returns undefined when file is missing", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    title: "Missing file",
    problem: "No file field"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when file is empty string", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "",
    title: "Empty file",
    problem: "File is empty"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when file is whitespace only", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "   ",
    title: "Whitespace file",
    problem: "File is whitespace"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when title is missing", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    problem: "No title field"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when title is empty string", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "",
    problem: "Title is empty"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when title is whitespace only", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "   ",
    problem: "Title is whitespace"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when problem is missing", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "Missing problem"
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when problem is empty string", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "Empty problem",
    problem: ""
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined when problem is whitespace only", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "Whitespace problem",
    problem: "   "
  });
  assert.equal(result, undefined);
});

test("normalizeFinding returns undefined for null input", () => {
  assert.equal(normalizeFinding(null), undefined);
});

test("normalizeFinding returns undefined for undefined input", () => {
  assert.equal(normalizeFinding(undefined), undefined);
});

test("normalizeFinding returns undefined for non-object input", () => {
  assert.equal(normalizeFinding("string"), undefined);
  assert.equal(normalizeFinding(42), undefined);
  assert.equal(normalizeFinding([]), undefined);
});

test("normalizeFinding returns a finding object when all required fields are present", () => {
  const result = normalizeFinding({
    severity: "high",
    category: "security",
    file: "src/a.ts",
    title: "Valid finding",
    problem: "A real problem"
  });
  assert.notEqual(result, undefined);
  assert.equal(result.file, "src/a.ts");
  assert.equal(result.title, "Valid finding");
  assert.equal(result.problem, "A real problem");
});
