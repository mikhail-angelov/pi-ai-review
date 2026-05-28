import test from "node:test";
import assert from "node:assert/strict";
import { parseJsonObject, extractFirstJsonObject } from "../src/core/json.js";

test("parse fenced json", () => {
  assert.deepEqual(parseJsonObject('```json\n{"findings":[]}\n```'), { findings: [] });
});

test("extract first json object from noisy output", () => {
  const output = "Here is the result:\n{\"summary\":\"ok\",\"findings\":[]}\nThanks";
  assert.equal(extractFirstJsonObject(output), '{"summary":"ok","findings":[]}');
  assert.deepEqual(parseJsonObject(output), { summary: "ok", findings: [] });
});

test("extract json with braces in string", () => {
  const output = 'x {"text":"brace } inside string", "findings":[]} y';
  assert.deepEqual(parseJsonObject(output), { text: "brace } inside string", findings: [] });
});

test("parseJsonObject throws when no JSON object exists in text", () => {
  assert.throws(
    () => parseJsonObject("just some text with no braces"),
    /Could not find a JSON object/
  );
});

test("parseJsonObject throws on empty string", () => {
  assert.throws(
    () => parseJsonObject(""),
    /Could not find a JSON object/
  );
});

test("parseJsonObject throws on whitespace-only string", () => {
  assert.throws(
    () => parseJsonObject("   "),
    /Could not find a JSON object/
  );
});
