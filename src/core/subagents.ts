import { spawn } from "node:child_process";
import { REVIEWERS } from "./config.js";
import { buildReviewerPrompt, buildAggregatorPrompt } from "./prompt.js";
import { parseJsonObject } from "./json.js";
import { estimateTokens, formatTokenCount } from "./tokens.js";
import type { Reviewer, ReviewerResult, SeverityLevel, SpinnerState } from "./types.js";

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
export const SPINNER_INTERVAL = 80; // ms between frames

interface SelectReviewersOptions {
  focus?: string[];
  changedFiles?: string[];
  runAllReviewers?: boolean;
}

interface RunReviewerSubagentsOptions {
  cwd: string;
  diff: string;
  changedFiles: string[];
  projectContext: string;
  reviewers: Reviewer[];
  minSeverity: SeverityLevel;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
  spinnerState: SpinnerState;
}

interface RunAggregatorOptions {
  cwd: string;
  diff: string;
  changedFiles: string[];
  projectContext: string;
  reviewerResults: ReviewerResult[];
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}

interface RunPiPrintOptions {
  cwd: string;
  prompt: string;
  signal?: AbortSignal;
}

export function selectReviewers({ focus = [] }: SelectReviewersOptions = {}): Reviewer[] {
  if (focus.length > 0) {
    const wanted = new Set(focus);
    return REVIEWERS.filter((reviewer) => wanted.has(reviewer.id));
  }

  return REVIEWERS;
}

export async function runReviewerSubagents({
  cwd,
  diff,
  changedFiles,
  projectContext,
  reviewers,
  minSeverity,
  signal,
  onProgress,
  spinnerState
}: RunReviewerSubagentsOptions): Promise<ReviewerResult[]> {
  const abortController = new AbortController();
  const total = reviewers.length;
  let completed = 0;
  let running = 0;
  let totalInTokens = 0;
  let totalOutTokens = 0;

  const emitTokenProgress = () => {
    const inStr = formatTokenCount(totalInTokens);
    const outStr = formatTokenCount(totalOutTokens);
    onProgress?.(`running:${running}  done:${completed}/${total}  in:${inStr}  out:${outStr}`);
  };

  const tasks = reviewers.map((reviewer) => async (): Promise<ReviewerResult> => {
    running += 1;
    spinnerState.running = running;
    onProgress?.(`Running ${reviewer.label}...`);
    emitTokenProgress();
    const prompt = buildReviewerPrompt({ reviewer, diff, changedFiles, projectContext, minSeverity });
    totalInTokens += estimateTokens(prompt);
    spinnerState.totalInTokens = totalInTokens;
    let raw: string;
    try {
      raw = await runPiPrint({ cwd, prompt, signal: combineSignals(signal, abortController.signal) });
    } catch (error) {
      abortController.abort(error);
      completed += 1;
      running -= 1;
      spinnerState.completed = completed;
      spinnerState.running = running;
      onProgress?.(`${reviewer.label} failed: ${(error as Error).message}`);
      emitTokenProgress();
      return {
        reviewer: reviewer.id,
        summary: `Skipped — ${(error as Error).message}`,
        findings: [],
        raw: "",
        error: (error as Error).message
      };
    }
    totalOutTokens += estimateTokens(raw);
    spinnerState.totalOutTokens = totalOutTokens;
    try {
      const parsed = parseJsonObject(raw);
      completed += 1;
      running -= 1;
      spinnerState.completed = completed;
      spinnerState.running = running;
      emitTokenProgress();
      return normalizeReviewerResult(reviewer.id, parsed, raw);
    } catch (error) {
      completed += 1;
      running -= 1;
      spinnerState.completed = completed;
      spinnerState.running = running;
      onProgress?.(`${reviewer.label} returned invalid JSON: ${(error as Error).message}`);
      emitTokenProgress();
      return {
        reviewer: reviewer.id,
        summary: `Skipped — invalid JSON: ${(error as Error).message}`,
        findings: [],
        raw,
        error: (error as Error).message
      };
    }
  });

  const results = await Promise.all(tasks.map((task) => task()));
  const failed = results.filter((r) => r.error);
  if (failed.length > 0) {
    onProgress?.(`${failed.length} reviewer(s) failed: ${failed.map((r) => r.reviewer).join(", ")}`);
  }
  return results;
}

export async function runAggregatorSubagent({ cwd, diff, changedFiles, projectContext, reviewerResults, signal, onProgress }: RunAggregatorOptions): Promise<ReviewerResult> {
  onProgress?.("Running Final Aggregator...");
  const prompt = buildAggregatorPrompt({ diff, changedFiles, projectContext, reviewerResults });
  const raw = await runPiPrint({ cwd, prompt, signal });
  const parsed = parseJsonObject(raw);
  return {
    reviewer: "aggregator",
    summary: typeof parsed["summary"] === "string" ? parsed["summary"] : "Aggregated review results.",
    findings: Array.isArray(parsed["findings"]) ? parsed["findings"] as ReviewerResult["findings"] : [],
    raw
  };
}

export async function runPiPrint({ cwd, prompt, signal }: RunPiPrintOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const subagentTimeout = (() => {
      const n = Number(process.env["PI_AI_REVIEW_TIMEOUT"]);
      return Number.isFinite(n) && n >= 0 ? n : 300_000;
    })();
    const timeoutSignal = AbortSignal.timeout(subagentTimeout);
    const combinedSignal = combineSignals(signal, timeoutSignal) as AbortSignal;

    const onAbort = () => {
      const reason = combinedSignal.reason as unknown;
      if (reason instanceof Error && reason.name === "TimeoutError") {
        reject(new Error(`pi subagent timed out after ${subagentTimeout / 1000}s`));
      } else if (reason instanceof Error) {
        reject(new Error(`pi subagent cancelled: ${reason.message}`));
      } else {
        reject(new Error("pi subagent cancelled"));
      }
    };

    if (combinedSignal.aborted) {
      onAbort();
      return;
    }

    combinedSignal.addEventListener("abort", onAbort, { once: true });

    const child = spawn("pi", ["--no-builtin-tools", "-p", "Follow the review instructions from stdin. Return JSON only."], {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      signal: combinedSignal,
      env: {
        ...process.env,
        PI_AI_REVIEW_SUBAGENT: "5"
      }
    });

    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => { stdout += chunk; });
    child.stderr.on("data", (chunk: string) => { stderr += chunk; });

    child.on("error", (error: Error) => {
      combinedSignal.removeEventListener("abort", onAbort);
      reject(error);
    });
    child.on("close", (code: number | null) => {
      combinedSignal.removeEventListener("abort", onAbort);
      if (code !== 0) {
        reject(new Error(`pi subagent exited with code ${code}: ${stderr || stdout}`));
        return;
      }
      resolve(stdout.trim());
    });

    child.stdin.end(prompt);
  });
}

function combineSignals(...signals: (AbortSignal | undefined)[]): AbortSignal | undefined {
  const valid = signals.filter((s): s is AbortSignal => s != null);
  if (valid.length === 0) return undefined;
  if (valid.length === 1) return valid[0];
  return AbortSignal.any(valid);
}

function normalizeReviewerResult(defaultReviewer: string, parsed: Record<string, unknown>, raw: string): ReviewerResult {
  return {
    reviewer: typeof parsed["reviewer"] === "string" ? parsed["reviewer"] : defaultReviewer,
    summary: typeof parsed["summary"] === "string" ? parsed["summary"] : "",
    findings: Array.isArray(parsed["findings"]) ? parsed["findings"] as ReviewerResult["findings"] : [],
    raw
  };
}

export function startSpinner({ total, getProgress }: { total: number; getProgress: () => SpinnerState }): { stop: () => void } {
  if (!process.stderr.isTTY) {
    return { stop: () => {} };
  }

  let frameIndex = 0;
  let intervalId: ReturnType<typeof setInterval>;

  const tick = () => {
    const frame = SPINNER_FRAMES[frameIndex % SPINNER_FRAMES.length];
    frameIndex += 1;
    const { completed, running, totalInTokens, totalOutTokens } = getProgress();
    const inStr = formatTokenCount(totalInTokens);
    const outStr = formatTokenCount(totalOutTokens);
    process.stderr.write(`\r${frame} Reviewing  running:${running}  done:${completed}/${total}  in:${inStr}  out:${outStr}`);
  };

  tick();
  intervalId = setInterval(tick, SPINNER_INTERVAL);

  function stop() {
    clearInterval(intervalId);
    process.stderr.write("\r\x1b[K"); // clear the spinner line
  }

  return { stop };
}
