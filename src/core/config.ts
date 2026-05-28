import type { ConfidenceLevel, Reviewer, SeverityLevel } from "./types.js";

export const REVIEWERS: Reviewer[] = [
  {
    id: "correctness",
    label: "Correctness Reviewer",
    defaultEnabled: true,
    fileHints: [],
    instructions: `Focus only on concrete behavior bugs introduced by the diff: broken control flow, wrong conditions, null/undefined edge cases, missing await on async calls, async race conditions, type-coercion bugs (== vs ===), incorrect data transformations, and regression risks. Ignore style, naming, and broad refactoring advice.`
  },
  {
    id: "security",
    label: "Security Reviewer",
    defaultEnabled: true,
    fileHints: ["auth", "session", "token", "jwt", "crypto", "upload", "route", "api", "server", "controller", "middleware", "redirect", "oauth", "webhook"],
    instructions: `Focus only on security-impacting issues: auth/authz bypass, unsafe input handling, injection, XSS, SSRF, path traversal, unsafe file upload, secrets exposure, insecure crypto/session handling, permission leaks, CSRF on state-mutating endpoints, open redirects, and ReDoS via user-controlled regex input. Do not invent threats without a changed-code path.`
  },
  {
    id: "tests",
    label: "Test Gap Reviewer",
    defaultEnabled: true,
    fileHints: [],
    instructions: `Focus only on important missing tests for changed behavior: regression tests for bug fixes, negative/edge cases, contract tests, and changed branch behavior. Do not ask for tests for trivial wiring, pure formatting changes, or purely declarative/configuration code. Do not complain about coverage percentages.`
  },
  {
    id: "architecture",
    label: "Architecture Reviewer",
    defaultEnabled: true,
    fileHints: ["server/", "client/", "packages/"],
    instructions: `Focus only on architecture boundary risks introduced by the diff: layering violations, circular dependencies, misplaced responsibilities, public API breaks, hidden coupling, and over-broad changes that violate project instructions. Avoid abstract design advice.`
  },
  {
    id: "frontend",
    label: "Frontend Reviewer",
    defaultEnabled: true,
    fileHints: [".tsx", ".jsx", "react", "component", "ui", "page", "frontend/", "app/", "client/", "css", "tailwind"],
    instructions: `Focus on frontend bugs: React state bugs, hook dependency mistakes, unstable keys, missing useEffect cleanup (subscriptions, event listeners, timers), SSR/hydration mismatches, broken forms, loading/error/empty states, accessibility regressions, unsafe rendering/XSS, stale async responses, and missing behavior tests. Ignore visual preferences.`
  },
  {
    id: "backend",
    label: "Backend Reviewer",
    defaultEnabled: true,
    fileHints: ["server", "api", "route", "controller", "service", "repository", "db", "schema", "migration", "express", "fastify"],
    instructions: `Focus on backend risks: API contract breaks, validation gaps, authz/resource ownership, transaction/idempotency issues, migration risks, N+1 queries, missing timeouts on outbound HTTP/DB calls, connection leaks in error paths, rate limiting gaps, missing error handling, and missing integration tests. Ignore formatting and simple style issues.`
  },
  {
    id: "performance",
    label: "Performance Reviewer",
    defaultEnabled: false,
    fileHints: ["query", "db", "cache", "search", "sort", "filter", "batch", "worker"],
    instructions: `Focus on performance regressions introduced by the diff: O(n²) or worse loops on unbounded data, N+1 queries, missing pagination on list endpoints, blocking the event loop with synchronous heavy computation, missing memoization on expensive repeated computations, and cache invalidation gaps. Ignore micro-optimizations and theoretical worst cases that are unreachable in practice.`
  }
];

export const DEFAULT_IGNORE_PATTERNS: RegExp[] = [
  /(^|\/)node_modules\//,
  /(^|\/)dist\//,
  /(^|\/)build\//,
  /(^|\/)coverage\//,
  /(^|\/)\.next\//,
  /(^|\/)\.turbo\//,
  /(^|\/)generated\//,
  /(^|\/)vendor\//,
  /package-lock\.json$/,
  /pnpm-lock\.yaml$/,
  /yarn\.lock$/,
  /bun\.lockb$/,
  /\.min\.(js|css)$/,
  /\.(png|jpg|jpeg|gif|webp|ico|svg|pdf|zip|gz|tar|mp4|mov|mp3|woff2?|ttf)$/i
];

export const SEVERITY_RANK: Record<SeverityLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4
};

export const CONFIDENCE_RANK: Record<ConfidenceLevel, number> = {
  low: 1,
  medium: 2,
  high: 3
};
