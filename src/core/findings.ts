import { CONFIDENCE_RANK, SEVERITY_RANK } from "./config.js";
import type { ConfidenceLevel, NormalizedFinding, RawFinding, ReviewerCategory, ReviewerResult, SeverityLevel } from "./types.js";

const VALID_CATEGORIES = new Set<ReviewerCategory>([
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

export function normalizeAndFilterFindings(
  findings: RawFinding[],
  { minSeverity = "medium" as SeverityLevel, minConfidence = "medium" as ConfidenceLevel, maxFindings = 20 } = {}
): NormalizedFinding[] {
  const normalized = findings
    .map(normalizeFinding)
    .filter((f): f is NormalizedFinding => f !== undefined)
    .filter((finding) => SEVERITY_RANK[finding.severity] >= SEVERITY_RANK[minSeverity])
    .filter((finding) => CONFIDENCE_RANK[finding.confidence] >= CONFIDENCE_RANK[minConfidence]);

  return dedupeFindings(normalized)
    .sort(compareFindings)
    .slice(0, maxFindings);
}

export function flattenReviewerFindings(reviewerResults: ReviewerResult[]): RawFinding[] {
  const findings: RawFinding[] = [];
  for (const result of reviewerResults) {
    for (const finding of result.findings) {
      findings.push({ ...finding, reviewers: mergeReviewers(finding["reviewers"], result.reviewer) });
    }
  }
  return findings;
}

export function normalizeFinding(finding: unknown): NormalizedFinding | undefined {
  if (!finding || typeof finding !== "object") return undefined;
  const raw = finding as Record<string, unknown>;
  const severity = normalizeEnum<SeverityLevel>(raw["severity"], SEVERITY_RANK, "low");
  const confidence = normalizeEnum<ConfidenceLevel>(raw["confidence"], CONFIDENCE_RANK, "low");
  const categoryKey = String(raw["category"] ?? "").toLowerCase();
  const category: ReviewerCategory = VALID_CATEGORIES.has(categoryKey as ReviewerCategory) ? categoryKey as ReviewerCategory : "correctness";
  const file = typeof raw["file"] === "string" ? raw["file"].trim() : "";
  const title = typeof raw["title"] === "string" ? raw["title"].trim() : "";
  const problem = typeof raw["problem"] === "string" ? raw["problem"].trim() : "";

  if (!file || !title || !problem) return undefined;

  return {
    severity,
    category,
    file,
    lineStart: toPositiveInt(raw["lineStart"]),
    lineEnd: toPositiveInt(raw["lineEnd"]),
    title,
    problem,
    whyItMatters: stringOrEmpty(raw["whyItMatters"]),
    suggestedFix: stringOrEmpty(raw["suggestedFix"]),
    suggestedTest: stringOrEmpty(raw["suggestedTest"]),
    confidence,
    reviewers: mergeReviewers(raw["reviewers"])
  };
}

export function dedupeFindings(findings: NormalizedFinding[]): NormalizedFinding[] {
  const byKey = new Map<string, NormalizedFinding>();
  for (const finding of findings) {
    const key = findingKey(finding);
    const previous = byKey.get(key);
    if (!previous) {
      byKey.set(key, finding);
      continue;
    }

    const better = compareFindings(finding, previous) < 0 ? finding : previous;
    better.reviewers = [...new Set([...previous.reviewers, ...finding.reviewers])];
    byKey.set(key, better);
  }
  return [...byKey.values()];
}

function findingKey(finding: NormalizedFinding): string {
  const lineBucket = finding.lineStart ? Math.floor(finding.lineStart / 5) * 5 : "file";
  const titleKey = finding.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 64);
  return `${finding.file}:${lineBucket}:${finding.category}:${titleKey}`;
}

function compareFindings(a: NormalizedFinding, b: NormalizedFinding): number {
  const severityDelta = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
  if (severityDelta !== 0) return severityDelta;
  const confidenceDelta = CONFIDENCE_RANK[b.confidence] - CONFIDENCE_RANK[a.confidence];
  if (confidenceDelta !== 0) return confidenceDelta;
  return a.file.localeCompare(b.file);
}

function normalizeEnum<T extends string>(value: unknown, map: Record<T, number>, fallback: T): T {
  const key = String(value ?? "").toLowerCase();
  return (Object.hasOwn(map, key) ? key : fallback) as T;
}

function toPositiveInt(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : undefined;
}

function stringOrEmpty(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function mergeReviewers(value: unknown, fallback?: string): string[] {
  const values = Array.isArray(value) ? value : value ? [value] : [];
  if (fallback) values.push(fallback);
  return [...new Set(values.map(String).filter(Boolean))];
}
