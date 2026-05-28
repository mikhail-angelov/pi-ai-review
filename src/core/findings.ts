import { CONFIDENCE_RANK, SEVERITY_RANK } from "./config.js";

const VALID_CATEGORIES = new Set([
  "correctness",
  "regression",
  "security",
  "test_gap",
  "architecture",
  "frontend",
  "backend",
  "api_contract",
  "performance"
]);

export function normalizeAndFilterFindings(findings, { minSeverity = "medium", minConfidence = "medium", maxFindings = 20 } = {}) {
  const normalized = findings
    .map(normalizeFinding)
    .filter(Boolean)
    .filter((finding) => SEVERITY_RANK[finding.severity] >= SEVERITY_RANK[minSeverity])
    .filter((finding) => CONFIDENCE_RANK[finding.confidence] >= CONFIDENCE_RANK[minConfidence]);

  return dedupeFindings(normalized)
    .sort(compareFindings)
    .slice(0, maxFindings);
}

export function flattenReviewerFindings(reviewerResults) {
  const findings = [];
  for (const result of reviewerResults) {
    for (const finding of result.findings ?? []) {
      findings.push({ ...finding, reviewers: mergeReviewers(finding.reviewers, result.reviewer) });
    }
  }
  return findings;
}

export function normalizeFinding(finding) {
  if (!finding || typeof finding !== "object") return undefined;
  const severity = normalizeEnum(finding.severity, SEVERITY_RANK, "low");
  const confidence = normalizeEnum(finding.confidence, CONFIDENCE_RANK, "low");
  const category = VALID_CATEGORIES.has(finding.category) ? finding.category : "correctness";
  const file = typeof finding.file === "string" ? finding.file.trim() : "";
  const title = typeof finding.title === "string" ? finding.title.trim() : "";
  const problem = typeof finding.problem === "string" ? finding.problem.trim() : "";

  if (!file || !title || !problem) return undefined;

  return {
    severity,
    category,
    file,
    lineStart: toPositiveInt(finding.lineStart),
    lineEnd: toPositiveInt(finding.lineEnd),
    title,
    problem,
    whyItMatters: stringOrEmpty(finding.whyItMatters),
    suggestedFix: stringOrEmpty(finding.suggestedFix),
    suggestedTest: stringOrEmpty(finding.suggestedTest),
    confidence,
    reviewers: mergeReviewers(finding.reviewers)
  };
}

export function dedupeFindings(findings) {
  const byKey = new Map();
  for (const finding of findings) {
    const key = findingKey(finding);
    const previous = byKey.get(key);
    if (!previous) {
      byKey.set(key, finding);
      continue;
    }

    const better = compareFindings(finding, previous) < 0 ? finding : previous;
    better.reviewers = [...new Set([...(previous.reviewers ?? []), ...(finding.reviewers ?? [])])];
    byKey.set(key, better);
  }
  return [...byKey.values()];
}

function findingKey(finding) {
  const lineBucket = finding.lineStart ? Math.floor(finding.lineStart / 5) * 5 : "file";
  const titleKey = finding.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 64);
  return `${finding.file}:${lineBucket}:${finding.category}:${titleKey}`;
}

function compareFindings(a, b) {
  const severityDelta = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
  if (severityDelta !== 0) return severityDelta;
  const confidenceDelta = CONFIDENCE_RANK[b.confidence] - CONFIDENCE_RANK[a.confidence];
  if (confidenceDelta !== 0) return confidenceDelta;
  return a.file.localeCompare(b.file);
}

function normalizeEnum(value, map, fallback) {
  const key = String(value ?? "").toLowerCase();
  return Object.hasOwn(map, key) ? key : fallback;
}

function toPositiveInt(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function stringOrEmpty(value) {
  return typeof value === "string" ? value.trim() : "";
}

function mergeReviewers(value, fallback) {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  if (fallback) values.push(fallback);
  return [...new Set(values.map(String).filter(Boolean))];
}
