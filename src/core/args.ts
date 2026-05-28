import { REVIEWERS, SEVERITY_RANK, CONFIDENCE_RANK } from "./config.js";
import type { ParsedArgs } from "./types.js";

const VALID_SCOPES = new Set(["all", "staged", "unstaged", "untracked"]);
const VALID_REVIEWERS = new Set(REVIEWERS.map((reviewer) => reviewer.id));
const VALID_SEVERITIES = new Set(Object.keys(SEVERITY_RANK));
const VALID_CONFIDENCES = new Set(Object.keys(CONFIDENCE_RANK));

export function parseCommandArgs(raw = ""): ParsedArgs {
  const tokens = tokenize(raw);
  const options: ParsedArgs = {
    scope: "all",
    focus: [],
    minSeverity: "medium",
    minConfidence: "medium",
    maxFindings: 20,
    writeReport: false,
    promptOnly: false,
    runAllReviewers: false
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];

    if (VALID_SCOPES.has(token)) {
      options.scope = token as ParsedArgs["scope"];
      continue;
    }

    if (VALID_REVIEWERS.has(token)) {
      options.focus.push(token);
      continue;
    }

    if (token === "--focus" || token === "-f") {
      const value = tokens[++i] ?? "";
      options.focus.push(...splitCsv(value).filter((item) => VALID_REVIEWERS.has(item)));
      continue;
    }

    if (token === "--min-severity") {
      const value = tokens[++i] ?? "";
      if (VALID_SEVERITIES.has(value)) options.minSeverity = value as ParsedArgs["minSeverity"];
      continue;
    }

    if (token === "--min-confidence") {
      const value = tokens[++i] ?? "";
      if (VALID_CONFIDENCES.has(value)) options.minConfidence = value as ParsedArgs["minConfidence"];
      continue;
    }

    if (token === "--max-findings") {
      const value = Number.parseInt(tokens[++i] ?? "", 10);
      if (Number.isFinite(value) && value > 0) options.maxFindings = value;
      continue;
    }

    if (token === "--write-report") options.writeReport = true;
    if (token === "--prompt-only") options.promptOnly = true;
    if (token === "--all-reviewers") options.runAllReviewers = true;
  }

  options.focus = [...new Set(options.focus)];
  return options;
}

function tokenize(input: string): string[] {
  return String(input)
    .match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)
    ?.map((token) => token.replace(/^['"]|['"]$/g, "")) ?? [];
}

function splitCsv(value: string): string[] {
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}
