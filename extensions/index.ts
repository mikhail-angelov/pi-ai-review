import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import { runAiReview } from "../src/core/review.js";
import { parseCommandArgs } from "../src/core/args.js";
import type { ConfidenceLevel, Scope, SeverityLevel } from "../src/core/types.js";

const ScopeEnum = StringEnum(["all", "staged", "unstaged", "untracked"]);
const SeverityEnum = StringEnum(["low", "medium", "high", "critical"]);
const ReviewerEnum = StringEnum([
  "correctness",
  "security",
  "tests",
  "architecture",
  "frontend",
  "backend"
]);

export default function aiReviewExtension(pi: ExtensionAPI) {
  pi.registerCommand("ai-review", {
    description: "Review uncommitted git changes with multiple isolated reviewer subagents",
    handler: async (args, ctx) => {
      const options = parseCommandArgs(args ?? "");
      ctx.ui.notify("AI Review: collecting local changes", "info");

      try {
        const result = await runAiReview({
          ...options,
          cwd: ctx.cwd,
          signal: ctx.signal,
          onProgress: (message: string) => ctx.ui.notify(`AI Review: ${message}`, "info")
        });

        pi.sendMessage({
          customType: "ai-review-report",
          content: result.report ?? "",
          display: true,
          details: {
            scope: result.scope,
            changedFiles: result.changedFiles,
            findings: result.findings,
            reviewers: result.reviewers.map((reviewer) => reviewer.id),
            aggregated: result.aggregated,
            totalInTokens: result.totalInTokens ?? 0,
            totalOutTokens: result.totalOutTokens ?? 0
          }
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        ctx.ui.notify(`AI Review failed: ${message}`, "error");
        throw error;
      }
    }
  });

  pi.registerTool({
    name: "ai_review_uncommitted_changes",
    label: "AI Review Uncommitted Changes",
    description: "Review local uncommitted git changes before commit using multiple specialist subagents. Use when the user asks to review local changes, staged changes, unstaged changes, or pre-commit risk.",
    parameters: Type.Object({
      scope: Type.Optional(ScopeEnum),
      focus: Type.Optional(Type.Array(ReviewerEnum)),
      minSeverity: Type.Optional(SeverityEnum),
      minConfidence: Type.Optional(SeverityEnum),
      maxFindings: Type.Optional(Type.Number({ description: "Maximum findings to return. Defaults to 20." })),
      writeReport: Type.Optional(Type.Boolean({ description: "Write ai-review.md in the repository root." })),
      runAllReviewers: Type.Optional(Type.Boolean({ description: "Run every reviewer even if file heuristics would skip some." }))
    }),
    promptSnippet: "ai_review_uncommitted_changes: pre-commit review for local git changes using specialist reviewers.",
    promptGuidelines: [
      "Use ai_review_uncommitted_changes when the user asks to review uncommitted, staged, unstaged, or pre-commit changes.",
      "Do not use ai_review_uncommitted_changes for broad repository audits or already-merged PRs unless the user explicitly asks for local diff review."
    ],
    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      onUpdate?.({ content: [{ type: "text", text: "Collecting changes and running review subagents..." }], details: {} });

      try {
        const result = await runAiReview({
          cwd: ctx.cwd,
          scope: (params.scope ?? "all") as Scope,
          focus: params.focus ?? [],
          minSeverity: (params.minSeverity ?? "medium") as SeverityLevel,
          minConfidence: (params.minConfidence ?? "medium") as ConfidenceLevel,
          maxFindings: params.maxFindings ?? 20,
          writeReport: params.writeReport ?? false,
          runAllReviewers: params.runAllReviewers ?? false,
          signal,
          onProgress: (message: string) => {
            onUpdate?.({ content: [{ type: "text", text: message }], details: {} });
          }
        });

        return {
          content: [{ type: "text", text: result.report ?? "" }],
          details: {
            scope: result.scope,
            changedFiles: result.changedFiles,
            findings: result.findings,
            reviewers: result.reviewers.map((reviewer) => reviewer.id),
            aggregated: result.aggregated,
            totalInTokens: result.totalInTokens ?? 0,
            totalOutTokens: result.totalOutTokens ?? 0
          }
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        onUpdate?.({ content: [{ type: "text", text: `AI Review failed: ${message}` }], details: {} });
        return {
          content: [{ type: "text", text: `AI Review failed: ${message}` }],
          details: {
            scope: params.scope ?? "all",
            changedFiles: [],
            findings: [],
            reviewers: [],
            aggregated: false,
            error: message
          }
        };
      }
    }
  });

  pi.on("session_start", async (_event, ctx) => {
    if (ctx.hasUI) {
      ctx.ui.notify("pi-ai-review loaded: use /ai-review", "info");
    }
  });
}
