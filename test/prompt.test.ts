import test from "node:test";
import assert from "node:assert/strict";
import { buildReviewerPrompt, buildAggregatorPrompt } from "../src/core/prompt.js";
import { REVIEWERS } from "../src/core/config.js";

const MINIMAL_DIFF = "diff --git a/src/a.ts b/src/a.ts\nindex abc..def 100644\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1 @@\n-old\n+new";

test("buildReviewerPrompt contains the reviewer label", () => {
  for (const reviewer of REVIEWERS) {
    const prompt = buildReviewerPrompt({
      reviewer,
      diff: MINIMAL_DIFF,
      changedFiles: ["src/a.ts"],
      projectContext: ""
    });
    assert.ok(prompt.includes(reviewer.label), `Expected label "${reviewer.label}" in prompt`);
  }
});

test("buildReviewerPrompt contains the reviewer instructions", () => {
  for (const reviewer of REVIEWERS) {
    const prompt = buildReviewerPrompt({
      reviewer,
      diff: MINIMAL_DIFF,
      changedFiles: ["src/a.ts"],
      projectContext: ""
    });
    assert.ok(prompt.includes(reviewer.instructions), `Expected instructions for "${reviewer.id}" in prompt`);
  }
});

test("buildReviewerPrompt contains minSeverity", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "",
    minSeverity: "high"
  });
  assert.ok(prompt.includes("high"), "Expected minSeverity 'high' in prompt");
});

test("buildReviewerPrompt defaults minSeverity to medium", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: ""
  });
  assert.ok(prompt.includes("medium"), "Expected default minSeverity 'medium' in prompt");
});

test("buildReviewerPrompt renders changed files list", () => {
  const changedFiles = ["src/a.ts", "src/b.ts", "src/c.ts"];
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles,
    projectContext: ""
  });
  assert.ok(prompt.includes("- src/a.ts"));
  assert.ok(prompt.includes("- src/b.ts"));
  assert.ok(prompt.includes("- src/c.ts"));
});

test("buildReviewerPrompt renders (none) for empty changed files", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: [],
    projectContext: ""
  });
  assert.ok(prompt.includes("(none)"));
});

test("buildReviewerPrompt includes project context when provided", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "Project uses Express with TypeScript"
  });
  assert.ok(prompt.includes("Project uses Express with TypeScript"));
});

test("buildReviewerPrompt shows fallback when project context is empty", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: ""
  });
  assert.ok(prompt.includes("(no project context files found)"));
});

test("buildReviewerPrompt truncates project context when it exceeds 36_000 chars", () => {
  const longContext = "x".repeat(40_000);
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: longContext
  });
  assert.ok(prompt.includes("[truncated"));
  assert.ok(prompt.length < longContext.length + 500);
});

test("buildReviewerPrompt truncates diff when it exceeds 120_000 chars", () => {
  const longDiff = "x".repeat(130_000);
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: longDiff,
    changedFiles: ["src/a.ts"],
    projectContext: ""
  });
  assert.ok(prompt.includes("[truncated"));
  assert.ok(prompt.length < longDiff.length + 500);
});

test("buildReviewerPrompt does not truncate when within limits", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "Short context"
  });
  assert.ok(!prompt.includes("[truncated"));
  assert.ok(prompt.includes(MINIMAL_DIFF));
  assert.ok(prompt.includes("Short context"));
});

test("buildReviewerPrompt includes JSON schema instructions", () => {
  const prompt = buildReviewerPrompt({
    reviewer: REVIEWERS[0],
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: ""
  });
  assert.ok(prompt.includes("Return JSON only"));
  assert.ok(prompt.includes('"severity"'));
  assert.ok(prompt.includes('"file"'));
  assert.ok(prompt.includes('"title"'));
  assert.ok(prompt.includes('"problem"'));
});

test("buildAggregatorPrompt renders changed files list", () => {
  const changedFiles = ["src/a.ts", "src/b.ts"];
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles,
    projectContext: "",
    reviewerResults: []
  });
  assert.ok(prompt.includes("- src/a.ts"));
  assert.ok(prompt.includes("- src/b.ts"));
});

test("buildAggregatorPrompt renders (none) for empty changed files", () => {
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: [],
    projectContext: "",
    reviewerResults: []
  });
  assert.ok(prompt.includes("(none)"));
});

test("buildAggregatorPrompt includes reviewer results as JSON", () => {
  const reviewerResults = [
    { reviewer: "correctness", summary: "Found 2 bugs", findings: [], raw: "" },
    { reviewer: "security", summary: "No issues", findings: [], raw: "" }
  ];
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "",
    reviewerResults
  });
  assert.ok(prompt.includes('"reviewer": "correctness"'));
  assert.ok(prompt.includes('"reviewer": "security"'));
  assert.ok(prompt.includes("Found 2 bugs"));
  assert.ok(prompt.includes("No issues"));
});

test("buildAggregatorPrompt includes project context when provided", () => {
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "Project context for aggregator",
    reviewerResults: []
  });
  assert.ok(prompt.includes("Project context for aggregator"));
});

test("buildAggregatorPrompt shows fallback when project context is empty", () => {
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "",
    reviewerResults: []
  });
  assert.ok(prompt.includes("(no project context files found)"));
});

test("buildAggregatorPrompt truncates project context when it exceeds 24_000 chars", () => {
  const longContext = "x".repeat(30_000);
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: longContext,
    reviewerResults: []
  });
  assert.ok(prompt.includes("[truncated"));
});

test("buildAggregatorPrompt truncates diff when it exceeds 80_000 chars", () => {
  const longDiff = "x".repeat(90_000);
  const prompt = buildAggregatorPrompt({
    diff: longDiff,
    changedFiles: ["src/a.ts"],
    projectContext: "",
    reviewerResults: []
  });
  assert.ok(prompt.includes("[truncated"));
});

test("buildAggregatorPrompt does not truncate when within limits", () => {
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "Short",
    reviewerResults: []
  });
  assert.ok(!prompt.includes("[truncated"));
});

test("buildAggregatorPrompt includes JSON schema instructions", () => {
  const prompt = buildAggregatorPrompt({
    diff: MINIMAL_DIFF,
    changedFiles: ["src/a.ts"],
    projectContext: "",
    reviewerResults: []
  });
  assert.ok(prompt.includes("Return JSON only"));
  assert.ok(prompt.includes('"severity"'));
  assert.ok(prompt.includes('"reviewers"'));
});
