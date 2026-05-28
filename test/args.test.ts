import test from "node:test";
import assert from "node:assert/strict";
import { parseCommandArgs } from "../src/core/args.js";

test("parse default command args", () => {
  assert.deepEqual(parseCommandArgs(""), {
    scope: "all",
    focus: [],
    minSeverity: "medium",
    minConfidence: "medium",
    maxFindings: 20,
    writeReport: false,
    promptOnly: false,
    runAllReviewers: false
  });
});

test("parse scope, focus, severity, limits", () => {
  const args = parseCommandArgs("staged --focus security,backend --min-severity high --max-findings 5 --write-report");
  assert.equal(args.scope, "staged");
  assert.deepEqual(args.focus, ["security", "backend"]);
  assert.equal(args.minSeverity, "high");
  assert.equal(args.maxFindings, 5);
  assert.equal(args.writeReport, true);
});

test("parse reviewer aliases as direct tokens", () => {
  const args = parseCommandArgs("unstaged tests frontend --all-reviewers");
  assert.equal(args.scope, "unstaged");
  assert.deepEqual(args.focus, ["tests", "frontend"]);
  assert.equal(args.runAllReviewers, true);
});

test("--max-findings 0 falls back to default 20", () => {
  const args = parseCommandArgs("--max-findings 0");
  assert.equal(args.maxFindings, 20);
});

test("--max-findings abc falls back to default 20", () => {
  const args = parseCommandArgs("--max-findings abc");
  assert.equal(args.maxFindings, 20);
});

