# pi-ai-review

Low-noise multi-subagent AI review for **uncommitted git changes** in [pi.dev](https://pi.dev/).

It is designed for pre-commit review, not broad repository auditing.

## What it does

`pi-ai-review` adds:

- `/ai-review` slash command
- `ai_review_uncommitted_changes` tool callable by the Pi agent
- several isolated reviewer subagents:
  - correctness
  - security
  - tests
  - architecture
  - frontend
  - backend
  - performance (opt-in, disabled by default)
- final aggregator pass
- local normalization, severity filtering, and deduplication
- optional `ai-review.md` report output

The extension collects local git changes once, then fans out review prompts into isolated `pi -p` subprocesses. Subagents are run with `--no-builtin-tools`, so they analyze the diff passed to them instead of editing files.

## Requirements

- Node.js 20+
- Git
- Pi installed and authenticated

Install Pi:

```bash
npm install -g @earendil-works/pi-coding-agent
```

Authenticate inside Pi:

```text
/login
```

Select your provider, for example ChatGPT Plus/Pro (Codex).

## Local dev

```bash
npm install
npm test
```

Install into Pi globally:

```bash
pi install ./
```

Or install only for the current project:

```bash
pi install -l ./
```

Then open your target repository:

```bash
cd /path/to/your/repo
pi
```

Inside Pi:

```text
/reload
/ai-review
```

## Usage

Review all local changes:

```text
/ai-review
```

Review only staged changes:

```text
/ai-review staged
```

Review only unstaged changes:

```text
/ai-review unstaged
```

Run all reviewers, even if file heuristics would skip some:

```text
/ai-review --all-reviewers
```

Focus on specific reviewers:

```text
/ai-review --focus security,backend
```

Write a markdown report:

```text
/ai-review --write-report
```

Change threshold:

```text
/ai-review --min-severity high
```

Tune parallelism:

```text
/ai-review --max-parallel 2
```

## Natural language usage

You can also ask Pi:

```text
Review my uncommitted changes before commit. Focus on backend auth and missing tests.
```

The extension exposes the `ai_review_uncommitted_changes` tool so the main agent can call it directly.

## Tool parameters

```json
{
  "scope": "all | staged | unstaged | untracked",
  "focus": ["correctness", "security", "tests", "architecture", "frontend", "backend", "performance"],
  "minSeverity": "low | medium | high | critical",
  "maxFindings": 20,
  "writeReport": false,
  "runAllReviewers": false
}
```

## Architecture

```text
Pi user command/tool
  ↓
collectGitChanges
  ├─ git diff --cached
  ├─ git diff
  └─ git ls-files --others --exclude-standard
  ↓
loadProjectContext
  ├─ AGENTS.md
  ├─ SYSTEM.md
  ├─ code_review.md
  ├─ .pi/AGENTS.md
  ├─ README.md
  └─ package.json / tsconfig / test configs
  ↓
selectReviewers
  ├─ correctness
  ├─ security
  ├─ tests
  ├─ architecture
  ├─ frontend
  ├─ backend
  └─ performance (opt-in)
  ↓
run reviewer subagents with: pi --no-builtin-tools -p
  ↓
run aggregator subagent
  ↓
normalize + filter + dedupe
  ↓
Pi report
```

## Files

```text
pi-ai-review/
  extensions/index.ts                # Pi extension entrypoint
  src/core/                          # Pure Node.js core logic
  skills/ai-review/SKILL.md          # Pi skill instructions
  prompts/ai-review.md               # Prompt template
  schemas/review-findings.schema.json
  test/                              # Node tests for core logic
```

## Review philosophy

The extension intentionally avoids noisy comments.

It should report only:

- correctness bugs
- regression risks
- important missing tests
- security risks
- frontend state/UX bugs
- backend validation/auth/data consistency bugs
- API/type contract breaks
- performance regressions (opt-in)

It should not report:

- formatting
- naming preferences
- subjective style
- broad architecture advice unrelated to the diff
- issues not tied to changed files

## Notes and limitations

- Real AI review requires a working local `pi` binary and authenticated provider.
- Each reviewer starts a separate `pi -p` process. This gives isolation but costs more tokens than one combined prompt.
- `--max-parallel` defaults to `3` to avoid too many simultaneous provider requests.
- The core tests do not call Pi or any remote model.
- Subagents use `--no-builtin-tools`, so they should not mutate files.
- If the LLM aggregator fails or returns invalid JSON, the extension falls back to local dedupe of reviewer findings.

## Development

Print generated reviewer prompts without calling Pi:

```bash
node src/dev-print-prompt.mjs --all-reviewers
```

Run tests:

```bash
npm test
```
