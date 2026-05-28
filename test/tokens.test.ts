import test from "node:test";
import assert from "node:assert/strict";
import { estimateTokens, formatTokenCount } from "../src/core/tokens.js";

test("estimateTokens returns 0 for empty string", () => {
  assert.equal(estimateTokens(""), 0);
});

test("estimateTokens returns 0 for non-string input", () => {
  assert.equal(estimateTokens(null), 0);
  assert.equal(estimateTokens(undefined), 0);
  assert.equal(estimateTokens(123), 0);
});

test("estimateTokens counts ~4 chars per token", () => {
  assert.equal(estimateTokens("abcd"), 1);
  assert.equal(estimateTokens("abcdefgh"), 2);
  assert.equal(estimateTokens("a"), 1);
});

test("estimateTokens rounds up", () => {
  assert.equal(estimateTokens("abcde"), 2);
});

test("formatTokenCount formats numbers under 1000", () => {
  assert.equal(formatTokenCount(0), "0");
  assert.equal(formatTokenCount(500), "500");
  assert.equal(formatTokenCount(999), "999");
});

test("formatTokenCount formats thousands with K suffix", () => {
  assert.equal(formatTokenCount(1000), "1.0K");
  assert.equal(formatTokenCount(1500), "1.5K");
  assert.equal(formatTokenCount(10000), "10K");
  assert.equal(formatTokenCount(12345), "12K");
});

test("formatTokenCount formats millions with M suffix", () => {
  assert.equal(formatTokenCount(999_500), "1.0M");
  assert.equal(formatTokenCount(1_000_000), "1.0M");
  assert.equal(formatTokenCount(2_500_000), "2.5M");
});
