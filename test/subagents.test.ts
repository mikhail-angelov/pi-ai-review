import test from "node:test";
import assert from "node:assert/strict";
import { selectReviewers } from "../src/core/subagents.js";
import type { ReviewerResult } from "../src/core/types.js";

test("selects all 6 reviewers by default (no heuristic filtering)", () => {
  const reviewers = selectReviewers({ changedFiles: ["docs/readme.md"] }).map((reviewer) => reviewer.id);
  assert.deepEqual(reviewers.sort(), ["architecture", "backend", "correctness", "frontend", "security", "tests"]);
});

test("selects all 6 reviewers regardless of file types", () => {
  const reviewers = selectReviewers({ changedFiles: ["src/components/Button.tsx"] }).map((reviewer) => reviewer.id);
  assert.deepEqual(reviewers.sort(), ["architecture", "backend", "correctness", "frontend", "security", "tests"]);
});

test("focus overrides heuristics", () => {
  const reviewers = selectReviewers({ focus: ["security"], changedFiles: ["src/components/Button.tsx"] }).map((reviewer) => reviewer.id);
  assert.deepEqual(reviewers, ["security"]);
});

test("partial reviewer failures return successful results alongside error results", async () => {
  // Verify the error result shape
  const errorResult: ReviewerResult = {
    reviewer: "test-reviewer",
    summary: "Skipped — something went wrong",
    findings: [],
    raw: "",
    error: "something went wrong"
  };

  assert.equal(errorResult.reviewer, "test-reviewer");
  assert.equal(errorResult.summary, "Skipped — something went wrong");
  assert.deepEqual(errorResult.findings, []);
  assert.equal(errorResult.raw, "");
  assert.equal(errorResult.error, "something went wrong");

  // Verify that flattenReviewerFindings handles error results gracefully
  const { flattenReviewerFindings } = await import("../src/core/findings.js");

  const mixedResults: ReviewerResult[] = [
    {
      reviewer: "correctness",
      summary: "Found issues",
      findings: [{ severity: "high", category: "correctness", file: "test.js", title: "Bug", problem: "A bug" }],
      raw: "{}"
    },
    errorResult
  ];

  const flattened = flattenReviewerFindings(mixedResults);
  assert.equal(flattened.length, 1);
  assert.equal((flattened[0]["reviewers"] as string[])[0], "correctness");
});

test("runPiPrint rejects with timeout error when subprocess hangs", async () => {
  // Use a dynamic import with a query param to bust the cache
  const origTimeout = process.env["PI_AI_REVIEW_TIMEOUT"];
  process.env["PI_AI_REVIEW_TIMEOUT"] = "200"; // 200ms

  try {
    // Dynamic import with cache bust via query param
    const mod = await import("../src/core/subagents.js?v=" + Date.now());

    await assert.rejects(
      mod.runPiPrint({
        cwd: "/tmp",
        prompt: "test prompt",
        signal: undefined
      }),
      (err: Error) => {
        assert.ok(
          err.message.includes("timed out") || err.message.includes("timeout"),
          `Expected timeout message, got: ${err.message}`
        );
        return true;
      }
    );
  } finally {
    if (origTimeout !== undefined) {
      process.env["PI_AI_REVIEW_TIMEOUT"] = origTimeout;
    } else {
      delete process.env["PI_AI_REVIEW_TIMEOUT"];
    }
  }
});

test("runPiPrint rejects with cancellation for AbortController.abort() (no reason)", async () => {
  const origTimeout = process.env["PI_AI_REVIEW_TIMEOUT"];
  process.env["PI_AI_REVIEW_TIMEOUT"] = "10000"; // 10s (won't be reached)

  try {
    const mod = await import("../src/core/subagents.js?v=" + Date.now());
    const controller = new AbortController();

    // Abort immediately with no reason (default AbortError)
    controller.abort();

    await assert.rejects(
      mod.runPiPrint({
        cwd: "/tmp",
        prompt: "test prompt",
        signal: controller.signal
      }),
      (err: Error) => {
        assert.ok(
          err.message.includes("cancelled"),
          `Expected cancellation message, got: ${err.message}`
        );
        return true;
      }
    );
  } finally {
    if (origTimeout !== undefined) {
      process.env["PI_AI_REVIEW_TIMEOUT"] = origTimeout;
    } else {
      delete process.env["PI_AI_REVIEW_TIMEOUT"];
    }
  }
});

test("runPiPrint propagates sibling cancellation reason", async () => {
  const origTimeout = process.env["PI_AI_REVIEW_TIMEOUT"];
  process.env["PI_AI_REVIEW_TIMEOUT"] = "5000"; // 5s (won't be reached)

  try {
    const mod = await import("../src/core/subagents.js?v=" + Date.now());

    // Simulate what happens when a sibling task fails:
    // the abortController.abort(error) is called, and the signal
    // is passed to runPiPrint via combineSignals
    const controller = new AbortController();
    const error = new Error("sibling failed");
    controller.abort(error);

    // Verify that runPiPrint with the aborted signal rejects with
    // a cancellation message that includes the sibling's error
    await assert.rejects(
      mod.runPiPrint({
        cwd: "/tmp",
        prompt: "test",
        signal: controller.signal
      }),
      (err: Error) => {
        assert.ok(
          err.message.includes("cancelled"),
          `Expected cancellation message, got: ${err.message}`
        );
        assert.ok(
          err.message.includes("sibling failed"),
          `Expected cancellation message to include sibling error, got: ${err.message}`
        );
        return true;
      }
    );
  } finally {
    if (origTimeout !== undefined) {
      process.env["PI_AI_REVIEW_TIMEOUT"] = origTimeout;
    } else {
      delete process.env["PI_AI_REVIEW_TIMEOUT"];
    }
  }
});
