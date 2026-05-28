export function parseJsonObject(text: string): Record<string, unknown> {
  const cleaned = stripMarkdownFence(text.trim());
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const extracted = extractFirstJsonObject(cleaned);
    if (!extracted) throw new Error("Could not find a JSON object in model output");
    return JSON.parse(extracted) as Record<string, unknown>;
  }
}

export function stripMarkdownFence(text: string): string {
  const match = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : text;
}

export function extractFirstJsonObject(text: string): string | undefined {
  const start = text.indexOf("{");
  if (start < 0) return undefined;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;

    if (depth === 0) return text.slice(start, i + 1);
  }

  return undefined;
}
