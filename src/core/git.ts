import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_IGNORE_PATTERNS } from "./config.js";

export function collectGitChanges({ cwd = process.cwd(), scope = "all", maxFileBytes = 80_000 } = {}) {
  assertGitRepo(cwd);

  const sections = [];
  const changedFiles = new Set();

  if (scope === "all" || scope === "staged") {
    const diff = filterDiffByIgnoredFiles(runGit(cwd, ["diff", "--cached", "--no-ext-diff", "--unified=80"]));
    if (diff.trim()) sections.push(`# STAGED CHANGES\n${diff}`);
    for (const file of listChangedFilesFromDiff(diff)) changedFiles.add(file);
  }

  if (scope === "all" || scope === "unstaged") {
    const diff = filterDiffByIgnoredFiles(runGit(cwd, ["diff", "--no-ext-diff", "--unified=80"]));
    if (diff.trim()) sections.push(`# UNSTAGED CHANGES\n${diff}`);
    for (const file of listChangedFilesFromDiff(diff)) changedFiles.add(file);
  }

  if (scope === "all" || scope === "untracked") {
    const { diff, files } = getUntrackedDiff(cwd, maxFileBytes);
    if (diff.trim()) sections.push(`# UNTRACKED FILES\n${diff}`);
    for (const file of files) changedFiles.add(file);
  }

  return {
    diff: sections.join("\n\n"),
    changedFiles: [...changedFiles].sort(),
    scope
  };
}

export function assertGitRepo(cwd) {
  try {
    runGit(cwd, ["rev-parse", "--is-inside-work-tree"]);
  } catch {
    throw new Error(`Not a git repository: ${cwd}`);
  }
}

export function runGit(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 20 * 1024 * 1024
  });
}

function getUntrackedDiff(cwd, maxFileBytes) {
  const files = runGit(cwd, ["ls-files", "--others", "--exclude-standard"])
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((file) => !isIgnored(file));

  const chunks = [];
  const included = [];

  for (const file of files) {
    const abs = join(cwd, file);
    if (!existsSync(abs)) continue;
    const stat = statSync(abs);
    if (!stat.isFile() || stat.size > maxFileBytes) continue;

    let content = "";
    try {
      content = readFileSync(abs, "utf8");
    } catch {
      continue;
    }

    if (looksBinary(content)) continue;
    included.push(file);
    const rawLines = content.split("\n");
    const contentLines = rawLines.at(-1) === "" ? rawLines.slice(0, -1) : rawLines;
    chunks.push([
      `diff --git a/${file} b/${file}`,
      "new file mode 100644",
      "--- /dev/null",
      `+++ b/${file}`,
      `@@ -0,0 +1,${contentLines.length} @@`,
      contentLines.map((line) => `+${line}`).join("\n")
    ].join("\n"));
  }

  return { diff: chunks.join("\n\n"), files: included };
}

export function filterDiffByIgnoredFiles(diff) {
  if (!diff.trim()) return diff;
  const chunks = diff.split(/^diff --git /m);
  const kept = [];
  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    const normalized = `diff --git ${chunk}`;
    const file = extractFileFromChunk(normalized);
    if (!file || !isIgnored(file)) kept.push(normalized);
  }
  return kept.join("");
}

function extractFileFromChunk(chunk) {
  const match = chunk.match(/^diff --git a\/(.*?) b\/(.*?)$/m);
  return match?.[2] ?? match?.[1] ?? undefined;
}

export function listChangedFilesFromDiff(diff) {
  const files = new Set();
  for (const match of diff.matchAll(/^diff --git a\/(.*?) b\/(.*?)$/gm)) {
    const file = match[2] || match[1];
    if (file && !isIgnored(file)) files.add(file);
  }
  return [...files].sort();
}

export function isIgnored(path) {
  return DEFAULT_IGNORE_PATTERNS.some((pattern) => pattern.test(path));
}

function looksBinary(content) {
  return content.includes("\u0000");
}
