import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { collectGitChanges } from "./git.js";
import { loadProjectContext } from "./context.js";
import { selectReviewers, runReviewerSubagents, runAggregatorSubagent, startSpinner } from "./subagents.js";
import { flattenReviewerFindings, normalizeAndFilterFindings } from "./findings.js";
import { formatReport } from "./report.js";
import { buildReviewerPrompt, buildAggregatorPrompt } from "./prompt.js";
import { estimateTokens, formatTokenCount } from "./tokens.js";

export async function runAiReview(options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const scope = options.scope ?? "all";
  const minSeverity = options.minSeverity ?? "medium";
  const minConfidence = options.minConfidence ?? "medium";
  const maxFindings = options.maxFindings ?? 20;
  const onProgress = options.onProgress;

  onProgress?.("Collecting git changes...");
  const changes = collectGitChanges({ cwd, scope });

  if (!changes.diff.trim()) {
    const report = "# AI Review: uncommitted changes\n\nNo uncommitted changes found.";
    return {
      scope,
      changedFiles: [],
      reviewers: [],
      reviewerResults: [],
      findings: [],
      report,
      empty: true
    };
  }

  onProgress?.("Loading project context...");
  const projectContext = loadProjectContext({ cwd });
  const reviewers = selectReviewers({
    focus: options.focus ?? [],
    changedFiles: changes.changedFiles,
    runAllReviewers: options.runAllReviewers ?? false
  });

  if (options.promptOnly) {
    const prompts = reviewers.map((reviewer) => ({
      reviewer: reviewer.id,
      prompt: buildReviewerPrompt({
        reviewer,
        diff: changes.diff,
        changedFiles: changes.changedFiles,
        projectContext,
        minSeverity
      })
    }));
    return { scope, changedFiles: changes.changedFiles, reviewers, reviewerResults: [], findings: [], prompts };
  }

  // Shared mutable state for the spinner (updated by both review.js and subagents.js)
  const spinnerState = { completed: 0, running: 0, totalInTokens: 0, totalOutTokens: 0 };
  let aggregated = true;
  let findings = [];

  const spinner = startSpinner({
    total: reviewers.length + 1, // +1 for the aggregator
    getProgress: () => spinnerState
  });

  let reviewerResults;
  try {
    reviewerResults = await runReviewerSubagents({
      cwd,
      diff: changes.diff,
      changedFiles: changes.changedFiles,
      projectContext,
      reviewers,
      minSeverity,
      signal: options.signal,
      onProgress,
      spinnerState
    });

    // Count tokens from reviewer prompts and responses (update spinnerState)
    for (const result of reviewerResults) {
      if (result.raw) {
        spinnerState.totalOutTokens += estimateTokens(result.raw);
      }
    }
    for (const reviewer of reviewers) {
      const prompt = buildReviewerPrompt({ reviewer, diff: changes.diff, changedFiles: changes.changedFiles, projectContext, minSeverity });
      spinnerState.totalInTokens += estimateTokens(prompt);
    }

    // Mark reviewers as completed, aggregator is running
    spinnerState.completed = reviewers.length;
    spinnerState.running = 1;

    try {
      const aggregatorPrompt = buildAggregatorPrompt({
        diff: changes.diff,
        changedFiles: changes.changedFiles,
        projectContext,
        reviewerResults
      });
      spinnerState.totalInTokens += estimateTokens(aggregatorPrompt);

      const aggregatorResult = await runAggregatorSubagent({
        cwd,
        diff: changes.diff,
        changedFiles: changes.changedFiles,
        projectContext,
        reviewerResults,
        signal: options.signal,
        onProgress
      });
      spinnerState.totalOutTokens += estimateTokens(aggregatorResult.raw);
      spinnerState.completed += 1;
      spinnerState.running = 0;
      reviewerResults.push(aggregatorResult);
      findings = normalizeAndFilterFindings(aggregatorResult.findings, {
        minSeverity,
        minConfidence,
        maxFindings
      });
    } catch (error) {
      aggregated = false;
      spinnerState.completed += 1;
      spinnerState.running = 0;
      onProgress?.(`Aggregator failed; using local dedupe: ${error.message}`);
      findings = normalizeAndFilterFindings(flattenReviewerFindings(reviewerResults), {
        minSeverity,
        minConfidence,
        maxFindings
      });
    }
  } finally {
    spinner.stop();
  }

  const report = formatReport({
    scope,
    changedFiles: changes.changedFiles,
    reviewers,
    reviewerResults,
    findings,
    aggregated,
    totalInTokens: spinnerState.totalInTokens,
    totalOutTokens: spinnerState.totalOutTokens
  });

  if (options.writeReport) {
    try {
      writeFileSync(join(cwd, "ai-review.md"), report, "utf8");
    } catch (writeError) {
      onProgress?.(`Failed to write ai-review.md: ${writeError.message}`);
    }
  }

  onProgress?.(`Review complete — in:${formatTokenCount(spinnerState.totalInTokens)}  out:${formatTokenCount(spinnerState.totalOutTokens)}  findings:${findings.length}`);

  return {
    scope,
    changedFiles: changes.changedFiles,
    reviewers,
    reviewerResults,
    findings,
    report,
    aggregated,
    empty: false,
    totalInTokens: spinnerState.totalInTokens,
    totalOutTokens: spinnerState.totalOutTokens
  };
}