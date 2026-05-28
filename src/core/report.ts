import { formatTokenCount } from "./tokens.js";
import type { NormalizedFinding, Reviewer, ReviewerResult } from "./types.js";

interface FormatReportOptions {
  scope: string;
  changedFiles: string[];
  reviewers: Reviewer[];
  reviewerResults: ReviewerResult[];
  findings: NormalizedFinding[];
  aggregated?: boolean;
  totalInTokens?: number;
  totalOutTokens?: number;
}

export function formatReport({ scope, changedFiles, reviewers, reviewerResults, findings, aggregated = true, totalInTokens = 0, totalOutTokens = 0 }: FormatReportOptions): string {
  const lines: string[] = [];
  lines.push("# AI Review: uncommitted changes");
  lines.push("");
  lines.push(`Scope: \`${scope}\``);
  lines.push(`Changed files: ${changedFiles.length}`);
  lines.push(`Reviewers: ${reviewers.map((reviewer) => reviewer.id).join(", ") || "none"}`);
  lines.push(`Aggregation: ${aggregated ? "LLM aggregator + local dedupe" : "local dedupe only"}`);
  lines.push("");

  if (reviewerResults.length) {
    lines.push("## Reviewer summaries");
    for (const result of reviewerResults) {
      const status = result.error ? "⚠️ failed" : "✅ completed";
      lines.push(`- **${result.reviewer}**: ${result.summary || status}`);
    }
    lines.push("");
  }

  if (!findings.length) {
    lines.push("## Findings");
    lines.push("");
    lines.push("No high-confidence issues found.");
    lines.push("---");
    lines.push(`In tokens: ${formatTokenCount(totalInTokens)}  |  Out tokens: ${formatTokenCount(totalOutTokens)}`);
    return lines.join("\n");
  }

  lines.push("## Findings");
  lines.push("");

  findings.forEach((finding, index) => {
    lines.push(`### ${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`);
    lines.push("");
    lines.push(`- Category: ${finding.category}`);
    lines.push(`- Confidence: ${finding.confidence}`);
    lines.push(`- File: ${finding.file}${finding.lineStart ? `:${finding.lineStart}` : ""}`);
    if (finding.reviewers.length) lines.push(`- Reviewers: ${finding.reviewers.join(", ")}`);
    lines.push("");
    lines.push(`**Problem:** ${finding.problem}`);
    if (finding.whyItMatters) {
      lines.push("");
      lines.push(`**Why it matters:** ${finding.whyItMatters}`);
    }
    if (finding.suggestedFix) {
      lines.push("");
      lines.push(`**Suggested fix:** ${finding.suggestedFix}`);
    }
    if (finding.suggestedTest) {
      lines.push("");
      lines.push(`**Suggested test:** ${finding.suggestedTest}`);
    }
    lines.push("");
  });

  lines.push("---");
  lines.push(`In tokens: ${formatTokenCount(totalInTokens)}  |  Out tokens: ${formatTokenCount(totalOutTokens)}`);
  return lines.join("\n");
}
