import { spawn } from "node:child_process";
import { REVIEWERS } from "./config.js";
import { buildReviewerPrompt, buildAggregatorPrompt } from "./prompt.js";
import { parseJsonObject } from "./json.js";
import { estimateTokens, formatTokenCount } from "./tokens.js";

export const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
export const SPINNER_INTERVAL = 80; // ms between frames

export function selectReviewers({ focus = [], changedFiles = [], runAllReviewers = false } = {}) {
  if (focus.length > 0) {
    const wanted = new Set(focus);
    return REVIEWERS.filter((reviewer) => wanted.has(reviewer.id));
  }

  // Run all reviewers by default regardless of changed file heuristics.
  return REVIEWERS;
}

export async function runReviewerSubagents({ cwd, diff, changedFiles, projectContext, reviewers, minSeverity, signal, onProgress, spinnerState }) {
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

  const tasks = reviewers.map((reviewer) => async () => {
    running += 1;
    if (spinnerState) spinnerState.running = running;
    onProgress?.(`Running ${reviewer.label}...`);
    emitTokenProgress();
    const prompt = buildReviewerPrompt({ reviewer, diff, changedFiles, projectContext, minSeverity });
    totalInTokens += estimateTokens(prompt);
    if (spinnerState) spinnerState.totalInTokens = totalInTokens;
    let raw;
    try {
      raw = await runPiPrint({ cwd, prompt, signal: combineSignals(signal, abortController.signal) });
    } catch (error) {
      abortController.abort(error);
      completed += 1;
      running -= 1;
      if (spinnerState) { spinnerState.completed = completed; spinnerState.running = running; }
      onProgress?.(`${reviewer.label} failed: ${error.message}`);
      emitTokenProgress();
      return {
        reviewer: reviewer.id,
        summary: `Skipped — ${error.message}`,
        findings: [],
        raw: "",
        error: error.message
      };
    }
    totalOutTokens += estimateTokens(raw);
    if (spinnerState) spinnerState.totalOutTokens = totalOutTokens;
    try {
      const parsed = parseJsonObject(raw);
      completed += 1;
      running -= 1;
      if (spinnerState) { spinnerState.completed = completed; spinnerState.running = running; }
      emitTokenProgress();
      return normalizeReviewerResult(reviewer.id, parsed, raw);
    } catch (error) {
      completed += 1;
      running -= 1;
      if (spinnerState) { spinnerState.completed = completed; spinnerState.running = running; }
      onProgress?.(`${reviewer.label} returned invalid JSON: ${error.message}`);
      emitTokenProgress();
      return {
        reviewer: reviewer.id,
        summary: `Skipped — invalid JSON: ${error.message}`,
        findings: [],
        raw,
        error: error.message
      };
    }
  });

  let results;
  try {
    results = await runAllConcurrently(tasks);
    return results;
  } finally {
    if (results) {
      const failed = results.filter((r) => r.error);
      if (failed.length > 0) {
        onProgress?.(`${failed.length} reviewer(s) failed: ${failed.map((r) => r.reviewer).join(", ")}`);
      }
    }
  }
}

export async function runAggregatorSubagent({ cwd, diff, changedFiles, projectContext, reviewerResults, signal, onProgress }) {
  onProgress?.("Running Final Aggregator...");
  const prompt = buildAggregatorPrompt({ diff, changedFiles, projectContext, reviewerResults });
  const raw = await runPiPrint({ cwd, prompt, signal });
  const parsed = parseJsonObject(raw);
  return {
    reviewer: "aggregator",
    summary: parsed.summary ?? "Aggregated review results.",
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    raw
  };
}

export async function runPiPrint({ cwd, prompt, signal }) {
  return new Promise((resolve, reject) => {
    const subagentTimeout = (() => {
      const n = Number(process.env.PI_AI_REVIEW_TIMEOUT);
      return Number.isFinite(n) && n >= 0 ? n : 300_000;
    })();
    const timeoutSignal = AbortSignal.timeout(subagentTimeout);
    const combinedSignal = combineSignals(signal, timeoutSignal);

    const onAbort = () => {
      const reason = combinedSignal.reason;
      if (reason?.name === "TimeoutError") {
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
        // Prevent nested extension prompts from being confused by npm wrappers.
        PI_AI_REVIEW_SUBAGENT: "5"
      }
    });

    let stdout = "";
    let stderr = "";

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      combinedSignal.removeEventListener("abort", onAbort);
      reject(error);
    });
    child.on("close", (code) => {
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

function combineSignals(...signals) {
  const valid = signals.filter(Boolean);
  if (valid.length === 0) return undefined;
  if (valid.length === 1) return valid[0];
  return AbortSignal.any(valid);
}

function normalizeReviewerResult(defaultReviewer, parsed, raw) {
  return {
    reviewer: parsed.reviewer || defaultReviewer,
    summary: parsed.summary || "",
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    raw
  };
}

async function runAllConcurrently(tasks) {
  return Promise.all(tasks.map((task) => task()));
}

export function startSpinner({ total, getProgress }) {
  if (!process.stderr.isTTY) {
    return { stop: () => {} };
  }

  let frameIndex = 0;
  let intervalId;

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
