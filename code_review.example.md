# Project Code Review Rules

- Report only issues that can cause bugs, regressions, security problems, API contract breaks, or missing important tests.
- Do not report style-only issues.
- Do not suggest broad rewrites unless the changed code breaks an explicit project boundary.
- For backend code, always check auth, validation, ownership checks, error handling, and transactions.
- For frontend code, always check state lifecycle, async race conditions, forms, loading/error states, and accessibility regressions.
