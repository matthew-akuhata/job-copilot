import "dotenv/config";
import { evaluate } from "langsmith/evaluation";
import { parseArgs } from "node:util";
import { loadConfig } from "../src/config.js";
import { loadExperienceBank } from "../src/lib/experienceBank.js";
import { createModel } from "../src/model.js";
import { PROMPT_VERSION } from "../src/prompts.js";
import { resolveSystemPrompt } from "../src/promptSource.js";
import {
  answerLength,
  avgFitScore,
  grounding,
  letterLength,
  loadJudgeExamples,
  requirementsRecall,
  unverifiedShare,
  type TargetOutputs,
} from "./evaluators.js";
import { DATASET_NAME, FIXTURE_DIR, loadExamples } from "./examples.js";
import { createTarget } from "./target.js";

/**
 * pnpm eval                 run against the LangSmith dataset, upload an experiment
 * pnpm eval --local         run the committed fake fixtures locally, print scores, upload nothing
 * pnpm eval --strategy provider   compare structured-output strategies
 */
const { values } = parseArgs({
  options: {
    local: { type: "boolean", default: false },
    strategy: { type: "string" },
    prefix: { type: "string" },
  },
});

const config = loadConfig();
const structuredOutput = (values.strategy ?? config.structuredOutput) as "tool" | "provider";
const model = createModel(config);
const judge = createModel({ ...config, model: process.env.JUDGE_MODEL || config.model });
const { entries, source } = loadExperienceBank(config.experiencePath);
const prompt = await resolveSystemPrompt();
const judgeExamples = loadJudgeExamples();
const target = createTarget({ model, experience: entries, structuredOutput, systemPrompt: prompt.text });

const promptVersion = prompt.source === "local" ? PROMPT_VERSION : prompt.source;
const metadata = {
  model: config.model,
  promptVersion,
  promptSource: prompt.source,
  structuredOutput,
  experienceSource: source,
  judgeFewShot: judgeExamples.length,
};

if (values.local) {
  for (const ex of loadExamples(FIXTURE_DIR)) {
    const out = await target(ex.inputs);
    const results = [
      requirementsRecall(out, ex.referenceOutputs),
      answerLength(out),
      letterLength(out),
      await grounding(out, judge, judgeExamples),
    ];
    console.log(`\n${ex.id}`);
    for (const r of results) console.log(`  ${r.key.padEnd(20)} ${r.score.toFixed(2)}  ${r.comment ?? ""}`);
    if (out.citationIssues.length) console.log(`  citation issues: ${out.citationIssues.join("; ")}`);
  }
} else {
  type Args = { outputs: Record<string, any>; referenceOutputs?: Record<string, any> };
  const results = await evaluate((inputs: { adText: string; followUp?: string }) => target(inputs), {
    data: DATASET_NAME,
    evaluators: [
      ({ outputs, referenceOutputs }: Args) =>
        requirementsRecall(outputs as TargetOutputs, referenceOutputs as { mustHaves: string[] }),
      ({ outputs }: Args) => answerLength(outputs as TargetOutputs),
      ({ outputs }: Args) => letterLength(outputs as TargetOutputs),
      ({ outputs }: Args) => grounding(outputs as TargetOutputs, judge, judgeExamples),
    ],
    summaryEvaluators: [
      ({ outputs }: { outputs: Record<string, any>[] }) => avgFitScore(outputs as TargetOutputs[]),
      ({ outputs }: { outputs: Record<string, any>[] }) => unverifiedShare(outputs as TargetOutputs[]),
    ],
    experimentPrefix: values.prefix ?? `${config.model.replace(/^.*:/, "")}-${structuredOutput}-${promptVersion}`,
    metadata,
    maxConcurrency: 2,
  });
  console.log(`Experiment: ${results.experimentName}`);
}
