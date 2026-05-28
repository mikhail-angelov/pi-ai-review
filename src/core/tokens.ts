/**
 * Rough token estimation for prompt/review text.
 * Uses ~4 chars per token as a reasonable approximation for code/text mixed content.
 */
const CHARS_PER_TOKEN = 4;

export function estimateTokens(text) {
  if (typeof text !== "string") return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

export function formatTokenCount(count) {
  if (count >= 999_500) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(count >= 10_000 ? 0 : 1)}K`;
  return String(count);
}
