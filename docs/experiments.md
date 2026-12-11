# Eval and context experiments (milestone 6)

Run these in order once `pnpm eval` has a baseline. Each step uses the data from the one before.
Steps marked **UI** happen in LangSmith; the scripts only set them up.

## 1. Pairwise model comparison

1. Run two variants of the same dataset, for example:
   - `pnpm eval --prefix haiku-tool`
   - `MODEL=anthropic:claude-sonnet-5-5 pnpm eval --prefix sonnet-tool` (or `--strategy provider`)
2. `pnpm eval:pairwise <experimentA> <experimentB>`
3. **UI:** open the comparative experiment and read the judge's preferences per ad.

## 2. Pairwise annotation queue

1. `pnpm eval:queue <experimentA> <experimentB>` creates `job-copilot-pairwise` with the rubric and adds both experiments' runs.
2. **UI:** if you want LangSmith's side-by-side view, create a pairwise queue from the comparison page instead (Compare → Add to annotation queue) and reuse the rubric from `evals/annotationQueue.ts`.
3. **UI:** judge each pair yourself. Your preference is the ground truth.

## 3. Align the grounding judge

1. **UI:** in the baseline experiment, score `grounding` by hand for about 20 runs (1 = no invented claims).
2. **UI:** use Align Evals on the `grounding` evaluator to see where the judge and you disagree.
3. Copy each disagreement into `evals/data/judge-examples.json` (git-ignored; it quotes your answers):
   ```json
   [{ "input": "Answer 1 to ...\nCited entries:\n[payments-api] ...", "verdict": { "ungroundedClaims": [], "grounded": true }, "note": "'led' is supported by 'Led a team of four'" }]
   ```
4. Re-run `pnpm eval`. The experiment metadata records `judgeFewShot`, so you can compare before and after. Audit a handful of scores after each change.

## 4. Summary and online evaluators

1. Summary evaluators already run with `pnpm eval`: `avg_fit_score` and `unverified_share` (share of runs that stayed unverified after the citation retry).
2. **UI:** in the `job-copilot-dev` tracing project, add an online, multi-turn evaluator (Rules → Add rule → Online evaluation, thread level). Suggested prompt: "Did the user have to ask for a rewrite of any drafted answer? Score 1 if not, 0 if they did."

## 5. Context Hub (or prompt hub)

1. **UI:** check whether "Context" appears in the left-hand navigation on your Developer workspace.
2. If it doesn't, use the prompt hub:
   - `pnpm prompt:push --tag dev`
   - set `PROMPT_SOURCE=hub` and `PROMPT_REF=job-copilot-system:dev` in `.env`
   - `pnpm dev` and `pnpm cli` now print the prompt source, and `pnpm eval` records it as `promptVersion`.
   - **UI:** tag a tested commit `prod` and point `PROMPT_REF` at `job-copilot-system:prod` for day-to-day use.
3. If Context Hub is available, the same `resolveSystemPrompt` seam in `src/promptSource.ts` is where to pull the agent context instead. The experience bank may go there too (LangSmith may hold personal data); it must never go in git.

Done when the grounding judge agrees with your scores and the agent pulls its prompt from a versioned source.
