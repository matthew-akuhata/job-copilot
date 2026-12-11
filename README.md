# job-copilot

A local job application copilot built on LangChain v1's `createAgent`, served by the LangGraph dev server and traced to LangSmith.

Paste in a job ad. The agent extracts the role's requirements, matches them against a personal experience bank, drafts screening answers that cite experience entries, and logs the application to a local SQLite tracker once you approve.

Technical plan: [Job application copilot: local technical plan](https://claude.ai/artifact/3fWDfj1g3ah7TfchdhfXdN)

## Stack

Node 22, TypeScript and pnpm, one package. Versions are pinned exactly because the v1 packages are still moving.

| Concern | Package |
| --- | --- |
| Agent loop, middleware | `langchain` (v1), `@langchain/core` |
| Runtime, checkpointers, interrupts | `@langchain/langgraph` |
| Model | `@langchain/anthropic` (swappable for OpenAI or Ollama) |
| Local Agent Server and Studio | `@langchain/langgraph-cli` (`langgraphjs dev`) |
| Schemas | `zod` |
| Tracker storage | `better-sqlite3` |
| Tracing and evals | `langsmith` |
| Tests | `vitest` |

## Getting started

```sh
pnpm install
cp .env.example .env                            # add your Anthropic and LangSmith keys
cp data/experience.example.md data/experience.md # then write your real entries
pnpm dev               # local Agent Server + Studio
```

Other scripts: `pnpm cli` (terminal chat), `pnpm eval` (LangSmith evals), `pnpm eval:pull` (rebuild `evals/data/` from the LangSmith dataset), `pnpm test`, `pnpm typecheck`.

## Layout

```
langgraph.json          # graph entry (job_copilot -> src/agent.ts:agent)
data/
  experience.example.md # made-up entries, committed
  experience.md         # your real experience bank (git-ignored)
  tracker.db            # SQLite, created on first run (git-ignored)
src/
  agent.ts              # createAgent: model, tools, middleware, prompt
  prompts.ts
  schemas.ts            # zod: JobRequirements, FitReport, Application
  tools/                # extract_requirements, search_experience, save_application, list_applications
  middleware/           # experienceContext, citationGuard, structuredOutputRetry (custom)
  lib/                  # experienceBank.ts, tracker.ts
  cli.ts                # terminal chat with a SQLite checkpointer
evals/                  # dataset.ts, pull.ts, run.ts, evaluators.ts
  data/                 # real ads + labels (git-ignored)
  fixtures/             # two made-up examples, committed
test/                   # vitest unit tests for lib/ and tools/
```

## Milestones

1. **Skeleton.** `createAgent` with no tools answering in Studio, trace visible in LangSmith. *(scaffolded)*
2. **Read-only tools.** Experience bank parser, `search_experience`, `extract_requirements`, unit tests.
3. **Drafting and structured output.** System prompt, `FitReport` response format, `experienceContext` and `citationGuard` middleware.
4. **Writes and HITL.** SQLite tracker, `save_application`, `list_applications`, HITL, summarisation and call-limit middleware, CLI.
5. **Evals.** 10-example dataset, three evaluators, `pnpm eval`, baseline plus one comparison.
6. **Eval and context experiments.** Pairwise comparison, annotation queue, judge alignment, online evaluators, Context Hub.
7. **Cover letter.** Drafted from the same `FitReport`, checked by the same grounding evaluator.

Each milestone has a GitHub issue with tasks and acceptance criteria.

## Decisions

Agreed on 2026-12-11, on top of the technical plan.

1. **Learning first.** When choices conflict, pick the one that exercises more of LangChain v1. The bar for "done" is a tool trusted for real applications, not polish.
2. **Model.** Anthropic by default, `claude-haiku-5-5` as `MODEL`. Other providers only as eval comparisons.
3. **Personal data stays out of git.** The real experience bank (`data/experience.md`), real eval ads and labels (`evals/data/`) and the tracker are git-ignored. Only made-up examples are committed.
4. **LangSmith may see personal data** (traces, datasets, Context Hub). Git history may not.
5. **Eval dataset.** LangSmith holds the shared copy; `pnpm eval:pull` rebuilds `evals/data/` locally.
6. **Scope.** v1 drafts a fit report and screening answers. Cover letter is milestone 7. Resume tailoring is a later extension.
7. **Input.** Ads are pasted as text. No URL fetching in v1.
8. **Live grounding guard.** `citationGuard` middleware checks every drafted answer cites at least one experience id and that every cited id exists; it retries once, then flags the answer as unverified.
9. **Tracker.** Local SQLite, as planned.
10. **Workflow.** Each milestone is built as a PR by Claude and reviewed and merged by Matthew. PRs are stacked and opened together; merge them bottom-up. Every PR description has a "Concepts" section (v1 APIs used, why, doc links, what to try in Studio).
11. **Verification.** CI runs `pnpm typecheck` and `pnpm test` with LangChain fake chat models and no secrets. Live runs with the real key are rare (one Haiku smoke run per PR at most). LangSmith checks are left as checkboxes in each PR.

## Later extensions

- Resume tailoring (needs a resume source format and a renderer).
- Rebuild on Deep Agents (`createDeepAgent`) and compare traces and eval scores.
- Expose `search_experience` through a small local MCP server.
- Hosting: a Next.js route on Vercel, or LangSmith Plus to deploy the graph to Agent Server.
