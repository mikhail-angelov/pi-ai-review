---
name: ai-review
description: Review local uncommitted git changes before commit using specialist reviewer subagents.
---

# AI Review Skill

Use this skill when the user asks to review local git changes, staged changes, unstaged changes, pre-commit risk, security risk, missing tests, or regression risk.

Prefer the `ai_review_uncommitted_changes` tool over manual shell commands.

## Review philosophy

- Low noise is more important than exhaustive commentary.
- Prefer no finding over a weak finding.
- Findings must be tied to changed files.
- Ignore formatting, naming, and subjective style.
- Focus on issues the user may regret committing.

## Useful examples

- "review my uncommitted changes"
- "check staged changes before commit"
- "review security and backend only"
- "look for missing tests in this diff"

## Suggested tool parameters

- Default review: `{ "scope": "all" }`
- Staged only: `{ "scope": "staged" }`
- Security/backend focus: `{ "focus": ["security", "backend"] }`
- Full run: `{ "runAllReviewers": true }`
