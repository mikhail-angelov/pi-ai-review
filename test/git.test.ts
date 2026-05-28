import test from "node:test";
import assert from "node:assert/strict";
import { filterDiffByIgnoredFiles, isIgnored } from "../src/core/git.js";

test("filterDiffByIgnoredFiles removes node_modules chunk", () => {
  const diff = [
    "diff --git a/node_modules/foo/index.js b/node_modules/foo/index.js",
    "index abc..def 100644",
    "--- a/node_modules/foo/index.js",
    "+++ b/node_modules/foo/index.js",
    "@@ -1 +1 @@",
    "-old",
    "+new",
    "",
    "diff --git a/src/main.ts b/src/main.ts",
    "index 123..456 100644",
    "--- a/src/main.ts",
    "+++ b/src/main.ts",
    "@@ -10 +10 @@",
    "-console.log('old')",
    "+console.log('new')"
  ].join("\n");

  const result = filterDiffByIgnoredFiles(diff);
  assert.ok(!result.includes("node_modules"), "node_modules chunk should be removed");
  assert.ok(result.includes("src/main.ts"), "src/main.ts chunk should be kept");
});

test("filterDiffByIgnoredFiles removes dist/bundle.min.js matching .min.js pattern", () => {
  const diff = [
    "diff --git a/dist/bundle.min.js b/dist/bundle.min.js",
    "index abc..def 100644",
    "--- a/dist/bundle.min.js",
    "+++ b/dist/bundle.min.js",
    "@@ -1 +1 @@",
    "-old",
    "+new",
    "",
    "diff --git a/src/main.ts b/src/main.ts",
    "index 123..456 100644",
    "--- a/src/main.ts",
    "+++ b/src/main.ts",
    "@@ -10 +10 @@",
    "-console.log('old')",
    "+console.log('new')"
  ].join("\n");

  const result = filterDiffByIgnoredFiles(diff);
  assert.ok(!result.includes("bundle.min.js"), "min.js chunk should be removed");
  assert.ok(result.includes("src/main.ts"), "src/main.ts chunk should be kept");
});

test("filterDiffByIgnoredFiles keeps src/main.ts chunk", () => {
  const diff = [
    "diff --git a/src/main.ts b/src/main.ts",
    "index 123..456 100644",
    "--- a/src/main.ts",
    "+++ b/src/main.ts",
    "@@ -10 +10 @@",
    "-console.log('old')",
    "+console.log('new')"
  ].join("\n");

  const result = filterDiffByIgnoredFiles(diff);
  assert.equal(result, diff);
});

test("filterDiffByIgnoredFiles returns empty string for empty input", () => {
  assert.equal(filterDiffByIgnoredFiles(""), "");
  assert.equal(filterDiffByIgnoredFiles("   "), "   ");
});

test("isIgnored matches node_modules paths", () => {
  assert.ok(isIgnored("node_modules/foo/index.js"));
  assert.ok(isIgnored("a/node_modules/foo.js"));
});

test("isIgnored matches minified files", () => {
  assert.ok(isIgnored("dist/bundle.min.js"));
  assert.ok(isIgnored("dist/app.min.css"));
});

test("isIgnored does not match normal source files", () => {
  assert.ok(!isIgnored("src/main.ts"));
  assert.ok(!isIgnored("src/components/Button.tsx"));
  assert.ok(!isIgnored("README.md"));
});
