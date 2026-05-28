#!/usr/bin/env node
import { parseCommandArgs } from "./core/args.js";
import { runAiReview } from "./core/review.js";

const args = parseCommandArgs(`${process.argv.slice(2).join(" ")} --prompt-only`);
const result = await runAiReview({ ...args, cwd: process.cwd() });
console.log(JSON.stringify(result.prompts, null, 2));
