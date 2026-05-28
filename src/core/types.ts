export type SeverityLevel = "critical" | "high" | "medium" | "low";
export type ConfidenceLevel = "high" | "medium" | "low";
export type ReviewerCategory =
  | "correctness"
  | "regression"
  | "security"
  | "test_gap"
  | "architecture"
  | "frontend"
  | "backend"
  | "api_contract"
  | "performance";
export type Scope = "all" | "staged" | "unstaged" | "untracked";

export interface Reviewer {
  id: string;
  label: string;
  defaultEnabled: boolean;
  fileHints: string[];
  instructions: string;
}

export type RawFinding = Record<string, unknown>;

export interface NormalizedFinding {
  severity: SeverityLevel;
  category: ReviewerCategory;
  file: string;
  lineStart?: number;
  lineEnd?: number;
  title: string;
  problem: string;
  whyItMatters: string;
  suggestedFix: string;
  suggestedTest: string;
  confidence: ConfidenceLevel;
  reviewers: string[];
}

export interface ReviewerResult {
  reviewer: string;
  summary: string;
  findings: RawFinding[];
  raw: string;
  error?: string;
}

export interface SpinnerState {
  completed: number;
  running: number;
  totalInTokens: number;
  totalOutTokens: number;
}

export interface GitChanges {
  diff: string;
  changedFiles: string[];
  scope: string;
}

export interface ParsedArgs {
  scope: Scope;
  focus: string[];
  minSeverity: SeverityLevel;
  minConfidence: ConfidenceLevel;
  maxFindings: number;
  writeReport: boolean;
  promptOnly: boolean;
  runAllReviewers: boolean;
}

export interface ReviewOptions {
  cwd?: string;
  scope?: Scope;
  minSeverity?: SeverityLevel;
  minConfidence?: ConfidenceLevel;
  maxFindings?: number;
  focus?: string[];
  runAllReviewers?: boolean;
  promptOnly?: boolean;
  writeReport?: boolean;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}

export interface ReviewResult {
  scope: Scope;
  changedFiles: string[];
  reviewers: Reviewer[];
  reviewerResults: ReviewerResult[];
  findings: NormalizedFinding[];
  report?: string;
  aggregated?: boolean;
  empty: boolean;
  totalInTokens?: number;
  totalOutTokens?: number;
  prompts?: Array<{ reviewer: string; prompt: string }>;
}
