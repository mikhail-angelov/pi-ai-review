import test from "node:test";
import assert from "node:assert/strict";
import { formatReport } from "../src/core/report.js";
import type { NormalizedFinding, Reviewer, ReviewerResult } from "../src/core/types.js";

const SAMPLE_FINDINGS: NormalizedFinding[] = [
  {
    severity: "high",
    category: "security",
    file: "src/auth.ts",
    lineStart: 42,
    lineEnd: undefined,
    title: "Missing ownership check",
    problem: "Route does not check user ownership",
    whyItMatters: "Users could access other users' data",
    suggestedFix: "Add ownership verification middleware",
    suggestedTest: "Add test for cross-user access",
    confidence: "high",
    reviewers: ["security", "backend"]
  },
  {
    severity: "medium",
    category: "correctness",
    file: "src/utils.ts",
    lineStart: undefined,
    lineEnd: undefined,
    title: "Possible null reference",
    problem: "Variable may be null when accessed",
    whyItMatters: "",
    suggestedFix: "",
    suggestedTest: "",
    confidence: "medium",
    reviewers: ["correctness"]
  }
];

const SAMPLE_REVIEWERS: Reviewer[] = [
  { id: "correctness", label: "Correctness Reviewer", defaultEnabled: true, fileHints: [], instructions: "" },
  { id: "security", label: "Security Reviewer", defaultEnabled: true, fileHints: [], instructions: "" }
];

const SAMPLE_REVIEWER_RESULTS: ReviewerResult[] = [
  { reviewer: "correctness", summary: "Found 1 bug", findings: [], raw: "" },
  { reviewer: "security", summary: "Found 1 issue", findings: [], raw: "" }
];

test("formatReport includes header and scope", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("# AI Review: uncommitted changes"));
  assert.ok(report.includes("Scope: `all`"));
});

test("formatReport includes changed files count", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts", "src/b.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("Changed files: 2"));
});

test("formatReport includes reviewer ids", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("correctness"));
  assert.ok(report.includes("security"));
});

test("formatReport shows aggregated flag when aggregated is true", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS,
    aggregated: true
  });
  assert.ok(report.includes("LLM aggregator + local dedupe"));
});

test("formatReport shows non-aggregated flag when aggregated is false", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS,
    aggregated: false
  });
  assert.ok(report.includes("local dedupe only"));
});

test("formatReport with findings includes severity, title, problem", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("[HIGH] Missing ownership check"));
  assert.ok(report.includes("[MEDIUM] Possible null reference"));
  assert.ok(report.includes("Route does not check user ownership"));
  assert.ok(report.includes("Variable may be null when accessed"));
});

test("formatReport with findings includes category and confidence", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("Category: security"));
  assert.ok(report.includes("Confidence: high"));
  assert.ok(report.includes("Category: correctness"));
  assert.ok(report.includes("Confidence: medium"));
});

test("formatReport with findings includes file and line number", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("File: src/auth.ts:42"));
  assert.ok(report.includes("File: src/utils.ts"));
});

test("formatReport with findings includes reviewers list", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("Reviewers: security, backend"));
  assert.ok(report.includes("Reviewers: correctness"));
});

test("formatReport with findings includes optional fields", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("Why it matters:"));
  assert.ok(report.includes("Suggested fix:"));
  assert.ok(report.includes("Suggested test:"));
});

test("formatReport with no findings shows no-issues message", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: []
  });
  assert.ok(report.includes("No high-confidence issues found."));
  assert.ok(!report.includes("[HIGH]"));
});

test("formatReport with reviewer results includes summaries", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: SAMPLE_REVIEWER_RESULTS,
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("Reviewer summaries"));
  assert.ok(report.includes("correctness"));
  assert.ok(report.includes("security"));
  assert.ok(report.includes("Found 1 bug"));
  assert.ok(report.includes("Found 1 issue"));
});

test("formatReport with reviewer errors shows failed status", () => {
  const resultsWithError: ReviewerResult[] = [
    { reviewer: "correctness", summary: "", findings: [], raw: "", error: "LLM API error" },
    { reviewer: "security", summary: "", findings: [], raw: "" }
  ];
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: resultsWithError,
    findings: SAMPLE_FINDINGS
  });
  assert.ok(report.includes("⚠️ failed"));
  assert.ok(report.includes("✅ completed"));
});

test("formatReport without reviewer results omits summaries section", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings: SAMPLE_FINDINGS
  });
  assert.ok(!report.includes("Reviewer summaries"));
});

test("formatReport with no findings and no reviewer results produces minimal report", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: [],
    reviewers: [],
    reviewerResults: [],
    findings: []
  });
  assert.ok(report.includes("# AI Review: uncommitted changes"));
  assert.ok(report.includes("No high-confidence issues found."));
  assert.ok(report.includes("Reviewers: none"));
});

test("formatReport with token counts displays token summary at bottom", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: [],
    reviewerResults: [],
    findings: [
      {
        severity: "high",
        category: "security",
        file: "src/auth.ts",
        title: "Test",
        problem: "Test problem",
        whyItMatters: "",
        suggestedFix: "",
        suggestedTest: "",
        confidence: "high",
        reviewers: []
      }
    ],
    totalInTokens: 1500,
    totalOutTokens: 800
  });
  assert.ok(report.includes("In tokens: 1.5K"));
  assert.ok(report.includes("Out tokens: 800"));
});

test("formatReport with zero tokens displays zero", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: [],
    reviewers: [],
    reviewerResults: [],
    findings: [],
    totalInTokens: 0,
    totalOutTokens: 0
  });
  assert.ok(report.includes("In tokens: 0"));
  assert.ok(report.includes("Out tokens: 0"));
});

test("formatReport with large token counts formats with M suffix", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: [],
    reviewers: [],
    reviewerResults: [],
    findings: [],
    totalInTokens: 1_500_000,
    totalOutTokens: 2_500_000
  });
  assert.ok(report.includes("In tokens: 1.5M"));
  assert.ok(report.includes("Out tokens: 2.5M"));
});

test("formatReport with token counts and no findings shows token summary", () => {
  const report = formatReport({
    scope: "all",
    changedFiles: [],
    reviewers: [],
    reviewerResults: [],
    findings: [],
    totalInTokens: 2500,
    totalOutTokens: 1200
  });
  assert.ok(report.includes("In tokens: 2.5K"));
  assert.ok(report.includes("Out tokens: 1.2K"));
  assert.ok(report.includes("No high-confidence issues found."));
});

test("formatReport with finding that has no lineStart renders file without colon", () => {
  const findings: NormalizedFinding[] = [
    {
      severity: "low",
      category: "correctness",
      file: "src/a.ts",
      lineStart: undefined,
      lineEnd: undefined,
      title: "No line number",
      problem: "Finding without line number",
      whyItMatters: "",
      suggestedFix: "",
      suggestedTest: "",
      confidence: "high",
      reviewers: []
    }
  ];
  const report = formatReport({
    scope: "all",
    changedFiles: ["src/a.ts"],
    reviewers: SAMPLE_REVIEWERS,
    reviewerResults: [],
    findings
  });
  assert.ok(report.includes("File: src/a.ts"));
  assert.ok(!report.includes("src/a.ts:undefined"));
});
