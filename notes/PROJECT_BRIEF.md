# Project Brief: PR Zoom + Pseudo-Abstract

Working title: **PR Zoom** (repo-exploration mode: **Pseudo-Abstract**)

## Context

This is a portfolio project for an entry-level software engineering job search. It should demonstrate real engineering depth (parsing, cross-file analysis, caching, evaluation), not just calls to an LLM API. It must be deployed, reliable, and easy for an interviewer to try in under a minute.

I'm comfortable with TypeScript, React, Node/Express, PostgreSQL, and Prisma. Explain new concepts (such as the TypeScript compiler API, AST traversal, and diff matching) when you introduce them, because I need to be able to explain every design decision in interviews.

## What it does

A web app that makes code easier to understand by replacing code chunks with plain-language summaries that expand back into real code on click.

**Mode 1: PR Zoom (build first).** Paste a public GitHub pull request URL. The app groups the diff into meaningful changes and labels each one, for example:

- Behavior change
- Refactor (same behavior, different structure)
- Rename / move
- Tests
- Config / dependencies
- Docs / comments / formatting

Each group shows a one-line summary ("Adds a check that rejects expired invite codes") and expands to the actual diff. The goal is to let a human review a large PR faster by seeing its structure first.

**Mode 2: Pseudo-Abstract (build second).** Paste a public GitHub repo URL. Browse the file tree and source code with "semantic zoom":

- Folder → file → function → block, each level collapsible into a summary
- Mixed zoom: one chunk expanded to code while surrounding chunks stay summarized
- Highlight any code selection and get an explanation of what it does *in the context of the larger project*, using only the relevant related code (callers, imports, types), not the whole repo

## Core architecture principle

Both modes share one engine. Keep it independent of the mode that uses it.

```
core/
  fetch        – get files / diffs from the GitHub API
  parse        – TypeScript compiler API → functions, classes, blocks, references
  graph        – resolve imports and call sites across files
  chunk        – split code into meaningful units (by purpose, not just syntax)
  context      – select the minimal related code to send to the LLM for a chunk
  summarize    – LLM call with structured output; cites line ranges
  cache        – keyed by content hash + prompt version
pr/            – diff matching, change classification, PR view
repo/          – tree browsing, zoom levels, selection explain, repo view
```

**The parser does the structural work; the LLM only describes meaning.** Chunk boundaries, references, and diff matching come from code analysis, not the LLM.

## Tech stack

- TypeScript throughout
- Next.js (React) frontend, Node backend (Next.js API routes or a separate Express service; recommend one and explain why)
- PostgreSQL with Prisma for the cache, analysis results, and evaluation data
- TypeScript compiler API for parsing and reference resolution (Tree-sitter only if it's clearly better for a specific task)
- GitHub REST API for repos and PRs (unauthenticated to start; optional token from env)
- LLM provider behind a small interface so it can be swapped; structured JSON output
- Streaming responses to the UI

## Scope limits (important)

- **TypeScript / JavaScript only.** Other languages are out of scope.
- **Public repos and PRs only.** No auth or private repos in v1.
- **Size caps:** repos up to ~200 source files; PRs up to ~1,500 changed lines. Show a clear message when over the limit.
- **Lazy analysis:** summarize only what the user opens or what a PR touches.
- **Cost controls:** cache by content hash, rate-limit per IP, cap tokens per request.

## Non-goals for v1

- Visual dependency graph / diagram
- Private repos, GitHub OAuth, GitHub App integration
- Posting comments back to GitHub
- Languages other than TS/JS
- User accounts

## Evaluation (required)

Build a small evaluation harness, since measured results are a key part of the project:

- **PR mode:** hand-label ~50 changes across real public PRs with the correct category. Report classification accuracy, and compare against a simple baseline (e.g. LLM sees the raw diff with no parser-derived structure or context).
- **Repo mode:** for ~50 code selections, compare explanations generated with vs. without selected dependency context, rated on a simple rubric (correct / partly correct / wrong).
- Store labels and results in the repo so the numbers are reproducible. Report them in the README.

## Milestones

1. **Skeleton:** Next.js app, Postgres + Prisma, GitHub fetch for a PR's files and diff, raw diff rendered in the UI. Deployed.
2. **Parsing core:** parse before/after versions of changed files; identify which functions, classes, and blocks changed; resolve imports.
3. **Diff matching:** match old and new code units; detect renames and moves; separate formatting-only changes.
4. **Classification + summaries:** group changes, classify them, generate one-line summaries with line references; cache results.
5. **PR UI polish:** collapsible groups, expand-to-diff, loading/streaming states, error handling, size-limit messages.
6. **Evaluation for PR mode** + README with results. *PR Zoom is a complete, shippable project at this point.*
7. **Repo mode:** file tree browser, zoom levels using the same core, selection-explain with context selection.
8. **Evaluation for repo mode**, final polish, demo GIF in README.

## Quality bar

- Tests for the core engine (parsing, diff matching, context selection), using small fixture repos and PRs
- Clear error handling for bad URLs, GitHub rate limits, oversized input, and LLM failures
- Environment variables for all keys; nothing secret committed
- README covering: what it does, demo link, architecture diagram, design decisions, evaluation results, known limitations

## How to work with me

- Start by proposing a plan for milestone 1 and the folder structure before writing code.
- Work one milestone at a time; check in at the end of each.
- When there's a meaningful design choice (e.g. diff-matching approach, prompt structure, caching scheme), lay out the options and trade-offs briefly and ask before committing.
- Keep the code readable over clever; I need to understand and defend all of it.
