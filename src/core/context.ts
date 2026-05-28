import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DEFAULT_CONTEXT_FILES = [
  "AGENTS.md",
  "SYSTEM.md",
  "code_review.md",
  ".pi/AGENTS.md",
  ".pi/SYSTEM.md",
  "README.md",
  "package.json",
  "tsconfig.json",
  "vitest.config.ts",
  "jest.config.js",
  "eslint.config.js",
  "biome.json"
];

const MAX_CONTEXT_FILE_BYTES = 1_048_576; // 1 MB — skip files larger than this

export function loadProjectContext({ cwd = process.cwd(), maxFileChars = 12_000 } = {}): string {
  const parts: string[] = [];
  for (const relativePath of DEFAULT_CONTEXT_FILES) {
    const absolutePath = join(cwd, relativePath);
    try {
      const stats = statSync(absolutePath);
      if (stats.size > MAX_CONTEXT_FILE_BYTES) {
        parts.push(`## ${relativePath}\n*[skipped — file too large (${(stats.size / 1024 / 1024).toFixed(1)} MB)]*`);
        continue;
      }
    } catch {
      continue;
    }

    let content = "";
    try {
      content = readFileSync(absolutePath, "utf8");
    } catch {
      continue;
    }

    parts.push(`## ${relativePath}\n${truncate(content, maxFileChars)}`);
  }

  return parts.join("\n\n");
}

export function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n\n...[truncated ${text.length - maxChars} chars]`;
}
