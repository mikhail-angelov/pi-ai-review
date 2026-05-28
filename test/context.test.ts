import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, openSync, writeSync, closeSync, statSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("loadProjectContext skips oversized files without crashing", async () => {
  // Create a temp directory with an oversized README.md
  const tmpDir = mkdtempSync(join(tmpdir(), "pi-ai-review-test-"));
  const readmePath = join(tmpDir, "README.md");

  try {
    // Write a file larger than the 1 MB threshold
    const chunk = "x".repeat(1024 * 100); // 100 KB chunks
    const fd = openSync(readmePath, "w");
    for (let i = 0; i < 11; i++) {
      writeSync(fd, chunk);
    }
    closeSync(fd);

    // Verify it's > 1 MB
    const stats = statSync(readmePath);
    assert.ok(stats.size > 1_048_576, `Test file should be > 1 MB, got ${stats.size} bytes`);

    // This should not throw or OOM
    const { loadProjectContext } = await import("../src/core/context.js");
    const context = loadProjectContext({ cwd: tmpDir });

    // Should include a skip message instead of the file content
    assert.ok(context.includes("skipped"), "Context should indicate the file was skipped");
    assert.ok(context.includes("MB"), "Context should mention the file size");
    assert.ok(!context.includes("...[truncated"), "Should not contain truncation message");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("loadProjectContext includes normal-sized files", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "pi-ai-review-test-"));
  const readmePath = join(tmpDir, "README.md");

  try {
    writeFileSync(readmePath, "# Test Project\n\nSmall file content.", "utf8");

    const { loadProjectContext } = await import("../src/core/context.js");
    const context = loadProjectContext({ cwd: tmpDir });

    assert.ok(context.includes("README.md"), "Context should include the file header");
    assert.ok(context.includes("Test Project"), "Context should include file content");
    assert.ok(!context.includes("skipped"), "Small files should not be skipped");
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});
