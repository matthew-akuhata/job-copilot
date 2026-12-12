# job-copilot: rules for Claude

- Read the "Decisions" section of the technical plan (https://claude.ai/artifact/3fWDfj1g3ah7TfchdhfXdN) before starting work.
- Never commit personal data: no real experience entries, real job ads, eval labels, tracker rows or `.env`. Use made-up examples in `data/experience.example.md` and `evals/fixtures/`. Check `git diff --cached` for personal content before every commit.
- Build each milestone as a PR; never merge. PRs are stacked: each targets the previous milestone's branch.
- Every PR description has a "Concepts" section (LangChain v1 APIs used, why, doc links, what to try in Studio) and a checklist of live checks for Matthew.
- Tests use LangChain fake chat models and must not need API keys. Live calls are rare (the cloud environment stores the key as `APP_ANTHROPIC_API_KEY`, because `ANTHROPIC_API_KEY` is reserved there): at most one Haiku smoke run per PR, and say in the PR which live runs happened.
- Pin exact dependency versions. Use pnpm. Node 22.
- Write user-facing text and prompts in Australian English.
