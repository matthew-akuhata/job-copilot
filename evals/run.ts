import "dotenv/config";
import { evaluate } from "langsmith/evaluation";
import { parseArgs } from "node:util";
import { loadConfig } from "../src/config.js";
import { loadExperienceBank } from "../src/lib/experienceBank.js";
import { createModel } from "../src/model.js";
import { PROMPT_VERSION } from "../src/prompts.js";
import { answerLength, grounding, requirementsRecall, type TargetOutputs } from "./evaluators.js";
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
const target = createTarget({ model, experience: entries, structuredOutput });

const metadata = { model: config.model, promptVersion: PROMPT_VERSION, structuredOutput, experienceSource: source };

if (values.local) {
  for (const ex of loadExamples(FIXTURE_DIR)) {
    const out = await target(ex.inputs);
    const results = [
      requirementsRecall(out, ex.referenceOutputs),
      answerLength(out),
      await grounding(out, judge),
    ];
    console.log(`\n${ex.id}`);
    for (const r of results) console.log(`  ${r.key.padEnd(20)} ${r.score.toFixed(2)}  ${r.comment ?? ""}`);
    if (out.citationIssues.length) console.log(`  citation issues: ${out.citationIssues.join("; ")}`);
  }
} else {
  type Args = { outputs: Record<string, any>; referenceOutputs?: Record<string, any> };
  const results = await evaluate((inputs: { adText: string }) => target(inputs), {
    data: DATASET_NAME,
    evaluators: [
      ({ outputs, referenceOutputs }: Args) =>
        requirementsRecall(outputs as TargetOutputs, referenceOutputs as { mustHaves: string[] }),
      ({ outputs }: Args) => answerLength(outputs as TargetOutputs),
      ({ outputs }: Args) => grounding(outputs as TargetOutputs, judge),
    ],
    experimentPrefix: values.prefix ?? `${config.model.replace(/^.*:/, "")}-${structuredOutput}-${PROMPT_VERSION}`,
    metadata,
    maxConcurrency: 2,
  });
  console.log(`Experiment: ${results.experimentName}`);
}
