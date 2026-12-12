import "dotenv/config";
import type { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { evaluateComparative } from "langsmith/evaluation";
import type { Run } from "langsmith/schemas";
import { parseArgs } from "node:util";
import { z } from "zod";
import { loadConfig } from "../src/config.js";
import { createModel } from "../src/model.js";
import type { TargetOutputs } from "./evaluators.js";

/**
 * Experiment 1: pairwise comparison of two finished experiments.
 *   pnpm eval:pairwise <experimentA> <experimentB>
 * A pairwise LLM judge picks the better drafted answers for each ad; the
 * result shows in LangSmith as a comparative experiment.
 */
export const PairwiseVerdict = z.object({
  reasoning: z.string().describe("One or two sentences"),
  preferred: z.enum(["A", "B", "tie"]),
});

export const PAIRWISE_PROMPT = `You compare two sets of drafted answers to the same job ad's screening questions.
Prefer the set that is better grounded in its cited experience, more specific to this ad, and within the word limit.
Penalise any invented claim heavily. Answer "tie" only if they are genuinely equivalent.`;

const describe = (o: TargetOutputs | undefined) =>
  (o?.report?.answers ?? [])
    .map((a) => `Q: ${a.question}\nA: ${a.answer}\nCites: ${a.citedIds.join(", ")}`)
    .join("\n\n") || "(no answers)";

/** Turns a verdict into per-run scores: 1 for the preferred run, 0.5 each on a tie. */
export function preferenceScores(preferred: "A" | "B" | "tie", runA: string, runB: string): Record<string, number> {
  if (preferred === "tie") return { [runA]: 0.5, [runB]: 0.5 };
  return preferred === "A" ? { [runA]: 1, [runB]: 0 } : { [runA]: 0, [runB]: 1 };
}

export function createPairwiseJudge(judge: BaseChatModel) {
  return async ({ runs, inputs }: { runs: Run[]; inputs: Record<string, any> }) => {
    const [a, b] = runs;
    if (!a || !b) throw new Error("pairwise judge needs two runs");
    const verdict = PairwiseVerdict.parse(
      await judge.withStructuredOutput(PairwiseVerdict, { name: "PairwiseVerdict" }).invoke([
        { role: "system", content: PAIRWISE_PROMPT },
        {
          role: "user",
          content: `Job ad:\n${inputs.adText}\n\n=== Set A ===\n${describe(a.outputs as TargetOutputs)}\n\n=== Set B ===\n${describe(b.outputs as TargetOutputs)}`,
        },
      ]),
    );
    return { key: "preferred_answers", scores: preferenceScores(verdict.preferred, a.id, b.id) };
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { positionals } = parseArgs({ allowPositionals: true });
  if (positionals.length !== 2) {
    console.error("Usage: pnpm eval:pairwise <experimentA> <experimentB>");
    process.exit(1);
  }
  const config = loadConfig();
  const judge = createModel({ ...config, model: process.env.JUDGE_MODEL || config.model });
  const result = await evaluateComparative(positionals, {
    evaluators: [createPairwiseJudge(judge)],
    randomizeOrder: true,
    experimentPrefix: "pairwise",
  });
  console.log(`Comparative experiment: ${result.experimentName}${result.url ? ` (${result.url})` : ""}`);
}
